'use strict';

const fs = require('node:fs/promises'),
  path = require('node:path'),
  crypto = require('node:crypto');
const fail = (status, message) => {
  throw Object.assign(new Error(message), {
    status
  });
};
function createBusinessMedia({
  query,
  pool,
  send,
  requireUser,
  currentUser,
  assertSameOrigin,
  rateLimitSubject,
  publicUrl,
  env = process.env,
  sharpImpl
}) {
  const directory = path.resolve(env.STYLE_UPLOAD_DIR || path.join(__dirname, '../var/business-images'));
  let cleanupRunning=false;
  async function cleanup(business=null){
    if(!business){const rows=await query('SELECT DISTINCT business_id FROM business_media WHERE created_at<UTC_TIMESTAMP()-INTERVAL 1 DAY LIMIT 200');for(const row of rows)await cleanup(row.business_id);return;}
    let c,stale=[];
    try{
      if(pool){c=await pool.getConnection();await c.beginTransaction();await c.execute('SELECT id FROM businesses WHERE id=? FOR UPDATE',[business]);}
      const run=c?async(sql,args)=>(await c.execute(sql,args))[0]:query;
      stale=await run(`SELECT m.id FROM business_media m WHERE m.created_at<UTC_TIMESTAMP()-INTERVAL 1 DAY AND m.business_id=? AND NOT EXISTS(SELECT 1 FROM businesses b WHERE b.logo_url LIKE CONCAT('%/media/',m.id,'.webp') OR b.cover_photo_url LIKE CONCAT('%/media/',m.id,'.webp')) AND NOT EXISTS(SELECT 1 FROM professionals p WHERE p.photo_url LIKE CONCAT('%/media/',m.id,'.webp')) LIMIT 200`,[business]);
      for(const row of stale)await run('DELETE FROM business_media WHERE id=?',[row.id]);
      if(c)await c.commit();
    }catch(error){if(c)await c.rollback();throw error}finally{c?.release()}
    for(const row of stale)if(/^[0-9a-f-]{36}$/i.test(row.id))await fs.unlink(path.join(directory,row.id+'.webp')).catch(e=>{if(e.code!=='ENOENT')throw e});
  }
  const interval=setInterval(async()=>{if(cleanupRunning)return;cleanupRunning=true;try{await cleanup()}catch{console.error('Unused image cleanup failed.')}finally{cleanupRunning=false}},3600000);interval.unref();
  const uploads=new Set();
  async function processImage(buffer, purpose) {
    const sharp = sharpImpl || require('sharp');
    let image, meta;
    try {
      image = sharp(buffer, {
        limitInputPixels: 32000000,
        failOn: 'error'
      });
      meta = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(meta.format) || meta.pages > 1) fail(400, 'Use a still JPG, PNG or WebP image.');
      const width = purpose === 'cover' ? 1600 : 512,
        height = purpose === 'cover' ? 900 : 512;
      return await image.rotate().resize(width, height, {
        fit: 'cover',
        withoutEnlargement: false
      }).webp({
        quality: 85
      }).toBuffer({
        resolveWithObject: true
      });
    } catch (e) {
      if (e.status) throw e;
      fail(400, 'This image could not be read. Use a JPG, PNG or WebP image up to 5 MB.');
    }
  }
  return async (req, res, url) => {
    const upload = url.pathname.match(/^\/api\/v1\/manage\/businesses\/([0-9a-f-]{36})\/media\/(logo|cover|staff)$/i),
      read = url.pathname.match(/^\/api\/v1\/media\/([0-9a-f-]{36})\.webp$/i);
    if (!upload && !read) return null;
    let uploadBusiness;
    try {
      if (read) {
        if (req.method !== 'GET') fail(405, 'Method not allowed.');
        const rows = await query('SELECT m.id,m.business_id,b.status FROM business_media m JOIN businesses b ON b.id=m.business_id WHERE m.id=?', [read[1]]);
        if (!rows.length) fail(404, 'Image not found.');
        if (rows[0].status !== 'active') {
          const user = await currentUser(req);
          if (!user) fail(404, 'Image not found.');
          if (user.role !== 'admin') {
            const members = await query('SELECT id FROM business_memberships WHERE business_id=? AND user_id=? AND active=1', [rows[0].business_id, user.id]);
            if (!members.length) fail(404, 'Image not found.');
          }
        }
        let data;
        try {
          data = await fs.readFile(path.join(directory, read[1] + '.webp'));
        } catch {
          fail(404, 'Image not found.');
        }
        res.writeHead(200, {
          'Content-Type': 'image/webp',
          'Content-Length': data.length,
          'Cache-Control': 'private, max-age=300',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox"
        });
        res.end(data);
        return;
      }
      if (req.method !== 'POST') fail(405, 'Method not allowed.');
      assertSameOrigin(req);
      const user = await requireUser(req, res, ['business_owner', 'staff', 'admin']);
      if (!user) return;
      const members = await query("SELECT id FROM business_memberships WHERE business_id=? AND user_id=? AND active=1 AND access_role IN ('owner','manager')", [upload[1], user.id]);
      if (!members.length) fail(403, 'Only this business’s owner or manager can upload images.');
      if (!rateLimitSubject('business-images', user.id, 30, 3600000)) fail(429, 'Too many image uploads. Try again later.');
      if (!/^image\/(jpeg|png|webp)(?:;|$)/i.test(req.headers['content-type'] || '')) fail(415, 'Use a JPG, PNG or WebP image.');
      const maximum = 5 * 1024 * 1024;
      if (Number(req.headers['content-length'] || 0) > maximum) fail(413, 'Choose an image smaller than 5 MB.');
      let total = 0;
      const chunks = [];
      for await (const chunk of req) {
        total += chunk.length;
        if (total > maximum) fail(413, 'Choose an image smaller than 5 MB.');
        chunks.push(chunk);
      }
      if (!total) fail(400, 'Choose an image first.');
      if(uploads.has(upload[1]))fail(409,'Another image is uploading for this business. Try again shortly.');
      uploadBusiness=upload[1];
      uploads.add(uploadBusiness);
      await cleanup(uploadBusiness);
      const existing=await query('SELECT id FROM business_media WHERE business_id=?',[uploadBusiness]);
      let storedBytes=0;for(const image of existing){if(!/^[0-9a-f-]{36}$/i.test(image.id))continue;try{storedBytes+=(await fs.stat(path.join(directory,image.id+'.webp'))).size}catch(e){if(e.code!=='ENOENT')throw e}}
      if(existing.length>=200||storedBytes>=100*1024*1024)fail(409,'This business has reached its image storage allowance. Remove unused images and wait for cleanup, or contact support.');
      const {
        data,
        info
      } = await processImage(Buffer.concat(chunks), upload[2]);
      const id = crypto.randomUUID(),
        file = path.join(directory, id + '.webp');
      await fs.mkdir(directory, {
        recursive: true,
        mode: 0o750
      });
      await fs.writeFile(file, data, {
        flag: 'wx',
        mode: 0o640
      });
      try {
        await query('INSERT INTO business_media(id,business_id,purpose,width,height) VALUES(?,?,?,?,?)', [id, upload[1], upload[2], info.width, info.height]);
      } catch (e) {
        await fs.unlink(file).catch(() => {});
        throw e;
      }
      return send(res, 201, {
        url: `${publicUrl.origin}/api/v1/media/${id}.webp`,
        width: info.width,
        height: info.height
      });
    } catch (e) {
      if (e.status) return send(res, e.status, {
        error: e.message
      });
      throw e;
    } finally {if(uploadBusiness)uploads.delete(uploadBusiness);}
  };
}
module.exports = {
  createBusinessMedia
};

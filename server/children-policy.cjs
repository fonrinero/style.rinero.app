'use strict';
module.exports=({pool,send,requireUser,assertSameOrigin,bodyJson})=>async(req,res,url)=>{
  const match=url.pathname.match(/^\/api\/v1\/businesses\/([0-9a-f-]{36})\/children$/i);if(!match)return null;
  if(!['GET','PUT'].includes(req.method))return send(res,405,{error:'Method not allowed.'});
  const user=await requireUser(req,res,['customer','business_owner','staff','admin']);if(!user)return;
  if(req.method==='PUT')assertSameOrigin(req);
  const connection=await pool.getConnection();
  try{
    await connection.beginTransaction();
    const [shops]=await connection.execute("SELECT b.id,b.accepts_children,b.minimum_child_age FROM businesses b JOIN business_memberships m ON m.business_id=b.id WHERE b.id=? AND m.user_id=? AND m.active=1 AND m.access_role IN ('owner','manager') FOR UPDATE",[match[1],user.id]);
    if(!shops.length){await connection.rollback();return send(res,403,{error:'This account does not have access to that area.'});}
    const [services]=await connection.execute('SELECT id,name,audience,children_allowed FROM services WHERE business_id=? AND active=1 ORDER BY name',[match[1]]);
    if(req.method==='GET'){await connection.commit();return send(res,200,{...shops[0],services});}
    const input=await bodyJson(req),age=input.minimum_child_age;
    if(typeof input.accepts_children!=='boolean'||!(age===null||Number.isInteger(age)&&age>=0&&age<=17)||!Array.isArray(input.services)||input.services.length>200){await connection.rollback();return send(res,400,{error:'Choose a child age policy and the services available to children.'});}
    const validIds=new Set(services.map(service=>service.id)),seen=new Set();
    for(const service of input.services){
      if(!service||!validIds.has(service.id)||typeof service.children_allowed!=='boolean'||seen.has(service.id)){await connection.rollback();return send(res,400,{error:'Choose valid services for this business.'});}
      seen.add(service.id);
    }
    await connection.execute('UPDATE businesses SET accepts_children=?,minimum_child_age=? WHERE id=?',[input.accepts_children,age,match[1]]);
    for(const service of input.services)await connection.execute('UPDATE services SET children_allowed=? WHERE id=? AND business_id=?',[service.children_allowed,service.id,match[1]]);
    await connection.commit();return send(res,200,{saved:true});
  }catch(error){await connection.rollback();throw error;}finally{connection.release();}
};

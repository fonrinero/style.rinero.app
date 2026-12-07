'use client';
import { T } from '../ui/language-provider';

import { useEffect, useRef, useState } from 'react';
export default function ImageUpload({
  businessId,
  purpose,
  label,
  value,
  onChange
}) {
  const [picture, setPicture] = useState(null),
    [zoom, setZoom] = useState(1),
    [x, setX] = useState(0),
    [y, setY] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const canvas = useRef(null),
    input = useRef(null);
  useEffect(() => () => {
    picture?.close?.();
  }, [picture]);
  useEffect(() => {
    if (!picture || !canvas.current) return;
    const ratio = purpose === 'cover' ? 16 / 9 : 1,
      w = picture.width,
      h = picture.height;
    let sw = w,
      sh = w / ratio;
    if (sh > h) {
      sh = h;
      sw = h * ratio;
    }
    sw /= zoom;
    sh /= zoom;
    const sx = (w - sw) * (x + 1) / 2,
      sy = (h - sh) * (y + 1) / 2;
    const ctx = canvas.current.getContext('2d');
    ctx.clearRect(0, 0, canvas.current.width, canvas.current.height);
    ctx.drawImage(picture, sx, sy, sw, sh, 0, 0, canvas.current.width, canvas.current.height);
  }, [picture, zoom, x, y, purpose]);
  async function select(event) {
    setError('');
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG or WebP image up to 10 MB.');
      return;
    }
    try {
      const image = await createImageBitmap(file);
      if (image.width * image.height > 32000000) {
        image.close();
        throw new Error('Choose an image smaller than 32 megapixels.');
      }
      setPicture(image);
      setZoom(1);
      setX(0);
      setY(0);
    } catch (e) {
      setError(e.message || 'This image could not be opened.');
    }
  }
  async function upload() {
    setBusy(true);
    setError('');
    try {
      const blob = await new Promise(resolve => canvas.current.toBlob(resolve, purpose === 'cover' ? 'image/jpeg' : 'image/png', 0.9));
      if (!blob) throw new Error('This image could not be prepared.');
      const response = await fetch(`/api/v1/manage/businesses/${businessId}/media/${purpose}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': blob.type
        },
        body: blob
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Image upload failed.');
      onChange(data.url);
      setPicture(null);
      input.current.value = '';
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <section className={`image-upload image-upload-${purpose}`}><h4>{label}</h4><p><T text={purpose === 'cover' ? 'Wide banner shown at the top of your public shop page.' : 'Optional image shown beside the business or professional’s name.'} /></p>{value && !picture && <img className="upload-preview" src={value} alt={`${label} preview`} />}<label className="upload-file-label"><T text={value ? 'Replace image' : 'Choose image'} /><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={select} /></label><small><T text={"JPG, PNG or WebP, up to 10 MB. Crop below before uploading."} /></small>{picture && <div className="image-crop"><canvas ref={canvas} width={purpose === 'cover' ? 1600 : 512} height={purpose === 'cover' ? 900 : 512} aria-label={`${label} crop preview`} /><label><T text={"Zoom"} /><input type="range" min="1" max="3" step="0.01" value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label><label><T text={"Move left / right"} /><input type="range" min="-1" max="1" step="0.01" value={x} onChange={e => setX(Number(e.target.value))} /></label><label><T text={"Move up / down"} /><input type="range" min="-1" max="1" step="0.01" value={y} onChange={e => setY(Number(e.target.value))} /></label><button type="button" className="button button-orange" disabled={busy} onClick={upload}><T text={busy ? 'Uploading…' : 'Use cropped image'} /></button><button type="button" className="account-switch" disabled={busy} onClick={() => setPicture(null)}><T text={"Cancel"} /></button></div>}{value && !picture && <button type="button" className="account-switch" onClick={() => onChange('')}><T text={"Remove image"} /></button>}{error && <p role="alert"><T text={error}/></p>}<small><T text={"Click Save on this form to apply image changes."} /></small></section>;
}

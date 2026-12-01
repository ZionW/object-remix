// Configure in Apps Script project properties: FOLDER_ID, ROOM_CODE, ADMIN_KEY.
function doGet(e) {
  const page = HtmlService.createTemplateFromFile('Index');
  const view = e && e.parameter && e.parameter.view;
  page.view = view === 'embed' ? 'embed' : view === 'class' || view === 'student' ? 'class' : 'teacher';
  const output = page.evaluate().setTitle('OBJECT REMIX');
  return page.view !== 'teacher' ? output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL) : output;
}
function config_(){return PropertiesService.getScriptProperties();}
function submitWork(d){
 const p=config_(), room=p.getProperty('ROOM_CODE');
 if(!room||!d)throw Error('作品提交尚未開放');
 if(!String(d.nick||'').trim()||!String(d.name||'').trim())throw Error('請填寫暱稱和商品名稱');
 const lock=LockService.getScriptLock();lock.waitLock(25000);
 try{
 const count=Number(p.getProperty('COUNT')||0);if(count>=80)throw Error('本場提交額度已滿');
 const mime=String(d.mime);if(!['image/png','image/jpeg','image/webp'].includes(mime))throw Error('不支援格式');
 if(typeof d.data!=='string'||d.data.length>2800000)throw Error('圖片過大');
 const bytes=Utilities.base64Decode(d.data);
 const b=i=>bytes[i]&255;
 const valid=mime==='image/png'?b(0)===137&&b(1)===80&&b(2)===78&&b(3)===71:mime==='image/jpeg'?b(0)===255&&b(1)===216&&b(2)===255:b(0)===82&&b(1)===73&&b(2)===70&&b(3)===70&&b(8)===87&&b(9)===69&&b(10)===66&&b(11)===80;
 if(!valid||bytes.length>2000000)throw Error('圖片格式或大小錯誤');
 const folder=DriveApp.getFolderById(p.getProperty('FOLDER_ID'));
 const id=Utilities.getUuid(), ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[mime];
 const f=folder.createFile(Utilities.newBlob(bytes,mime,id+'.'+ext));
 const meta={id:f.getId(),name:String(d.name||'未命名').slice(0,80),nick:String(d.nick||'匿名').slice(0,40),description:String(d.description||'').slice(0,300),room:room,date:new Date().toISOString()};
 f.setDescription(JSON.stringify(meta));p.setProperty('COUNT',String(count+1));return {ok:true};
 }finally{lock.releaseLock();}
}
function gallery(key){
 const p=config_();if(!p.getProperty('ADMIN_KEY')||key!==p.getProperty('ADMIN_KEY'))throw Error('教師密碼錯誤');
 const files=DriveApp.getFolderById(p.getProperty('FOLDER_ID')).getFiles(),out=[];
 while(files.hasNext()){const f=files.next();try{const m=JSON.parse(f.getDescription());if(!f.isTrashed()&&m.room===p.getProperty('ROOM_CODE')&&m.id===f.getId()&&typeof m.date==='string')out.push(m);}catch(e){}}
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
function imageData(key,id){
 const p=config_();if(!p.getProperty('ADMIN_KEY')||key!==p.getProperty('ADMIN_KEY'))throw Error('教師密碼錯誤');
 const f=DriveApp.getFileById(id),parents=f.getParents();let allowed=false;while(parents.hasNext())if(parents.next().getId()===p.getProperty('FOLDER_ID'))allowed=true;
 if(!allowed||f.isTrashed()||JSON.parse(f.getDescription()).room!==p.getProperty('ROOM_CODE'))throw Error('無權存取');
 const b=f.getBlob();return 'data:'+b.getContentType()+';base64,'+Utilities.base64Encode(b.getBytes());
}
function setClassGallery(key, enabled) {
  const p = config_();
  verifyTeacher_(p, key);
  const room = p.getProperty('ROOM_CODE');
  if (!room) throw Error('尚未設定場次代碼');
  if (enabled === true) p.setProperty('CLASS_GALLERY_ROOM', room);
  else p.deleteProperty('CLASS_GALLERY_ROOM');
  return enabled === true;
}

function classGalleryStatus(key) {
  const p = config_();
  verifyTeacher_(p, key);
  const room = p.getProperty('ROOM_CODE');
  return Boolean(room && p.getProperty('CLASS_GALLERY_ROOM') === room);
}

function verifyTeacher_(p, key) {
  const secret = p.getProperty('ADMIN_KEY');
  if (!secret || key !== secret) throw Error('教師密碼錯誤');
}

function verifyClass_() {
  const p = config_();
  const room = p.getProperty('ROOM_CODE');
  if (!room) throw Error('本場班級作品牆尚未開放');
  if (room !== p.getProperty('CLASS_GALLERY_ROOM')) throw Error('本場班級作品牆尚未開放');
  const key = p.getProperty('ADMIN_KEY');
  if (!key) throw Error('本場班級作品牆尚未開放');
  return key;
}

function classGallery() {
  return gallery(verifyClass_()).map(({id, description}) => ({id, description}));
}

function classImage(id) {
  return imageData(verifyClass_(), id);
}

function trashWorks(key, ids) {
  const p = config_();
  verifyTeacher_(p, key);
  if (!Array.isArray(ids) || !ids.length || ids.length > 80 ||
      ids.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{10,100}$/.test(id))) {
    throw Error('請選取本場作品');
  }
  const room = p.getProperty('ROOM_CODE');
  const folder = p.getProperty('FOLDER_ID');
  if (!room || !folder) throw Error('本場作品資料夾尚未設定');
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const result = { trashed: [], failed: [] };
    for (const id of new Set(ids)) {
      try {
        const file = DriveApp.getFileById(id);
        const parents = file.getParents();
        let belongs = false;
        while (parents.hasNext()) {
          if (parents.next().getId() === folder) belongs = true;
        }
        const meta = JSON.parse(file.getDescription());
        if (!belongs || meta.id !== id || meta.room !== room || !file.getMimeType().startsWith('image/')) {
          throw Error('無權刪除');
        }
        if (!file.isTrashed()) file.setTrashed(true);
        result.trashed.push(id);
      } catch (error) {
        result.failed.push(id);
      }
    }
    return result;
  } finally {
    lock.releaseLock();
  }
}

// Configure in Apps Script project properties: FOLDER_ID, ROOM_CODE, ADMIN_KEY.
function doGet() {
  const page = HtmlService.createTemplateFromFile('Index');
  page.view = 'teacher';
  page.invite = '';
  return page.evaluate().setTitle('OBJECT REMIX');
}
function config_(){return PropertiesService.getScriptProperties();}
function gallery(key){
 const p=config_();verifyTeacher_(p, key);
 return listWorks_(p);
}
function listWorks_(p) {
 const files=DriveApp.getFolderById(p.getProperty('FOLDER_ID')).getFiles(),out=[];
 while(files.hasNext()){const f=files.next();try{const m=JSON.parse(f.getDescription());if(!f.isTrashed()&&m.room===p.getProperty('ROOM_CODE')&&m.id===f.getId()&&typeof m.date==='string')out.push(m);}catch(e){}}
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
function imageData(key,id){
 const p=config_();verifyTeacher_(p, key);
 return readWorkImage_(p, id);
}
function readWorkImage_(p, id) {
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

function classInvite(key, renew) {
  const p = config_();
  verifyTeacher_(p, key);
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const room = p.getProperty('ROOM_CODE');
    if (!room) throw Error('尚未設定場次');
    const sameRoom = p.getProperty('CLASS_INVITE_ROOM') === room;
    let token = sameRoom ? p.getProperty('CLASS_INVITE') : '';
    if (!token || renew === true) {
      const values = {
        CLASS_INVITE: (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase(),
        CLASS_INVITE_ROOM: room
      };
      if (!token) values.CLASS_GALLERY_ROOM = room;
      p.setProperties(values);
      token = values.CLASS_INVITE;
    }
    return { token, enabled: p.getProperty('CLASS_GALLERY_ROOM') === room };
  } finally {
    lock.releaseLock();
  }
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

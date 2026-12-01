// Configure in Apps Script project properties: FOLDER_ID, ROOM_CODE, ADMIN_KEY.
function doGet(){return HtmlService.createHtmlOutputFromFile('Index').setTitle('OBJECT REMIX');}
function config_(){return PropertiesService.getScriptProperties();}
function submitWork(d){
 const p=config_(), room=p.getProperty('ROOM_CODE');
 if(!room||!d||d.room!==room)throw Error('場次代碼錯誤');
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
 while(files.hasNext()){const f=files.next();try{const m=JSON.parse(f.getDescription());if(m.room===p.getProperty('ROOM_CODE'))out.push(m);}catch(e){}}
 return out.sort((a,b)=>b.date.localeCompare(a.date));
}
function imageData(key,id){
 const p=config_();if(!p.getProperty('ADMIN_KEY')||key!==p.getProperty('ADMIN_KEY'))throw Error('教師密碼錯誤');
 const f=DriveApp.getFileById(id),parents=f.getParents();let allowed=false;while(parents.hasNext())if(parents.next().getId()===p.getProperty('FOLDER_ID'))allowed=true;
 if(!allowed||JSON.parse(f.getDescription()).room!==p.getProperty('ROOM_CODE'))throw Error('無權存取');
 const b=f.getBlob();return 'data:'+b.getContentType()+';base64,'+Utilities.base64Encode(b.getBytes());
}

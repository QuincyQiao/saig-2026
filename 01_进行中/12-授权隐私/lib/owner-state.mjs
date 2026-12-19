import fs from 'node:fs';
import path from 'node:path';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import {SqlState} from '../sqlite-store.mjs';

// Each owner directory has its own key. No key in SQLite, a response, or an audit export.
function ownerKey(file,create){
  if(create && !fs.existsSync(file)){
    const temp=file+'.'+randomUUID();
    fs.writeFileSync(temp,randomBytes(32),{flag:'wx',mode:0o600});
    try { fs.linkSync(temp,file); }
    catch (e) { if(e.code!=='EEXIST')throw e; }
    finally { fs.unlinkSync(temp); }
  }
  const key=fs.readFileSync(file);
  if(key.length!==32)throw Error('无效的授权密钥');
  return key;
}
function encrypt(key,context,value){
  const nonce=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(Buffer.from(context));
  const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return Buffer.concat([nonce,cipher.getAuthTag(),data]).toString('base64');
}
function decrypt(key,context,text){
  const bytes=Buffer.from(text,'base64');
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12),{authTagLength:16});
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8'));
}
const schema='owner-v1';
const context=(revision,pending,log)=>[schema,revision,pending.length,log.length].join('/')+'/';
export class OwnerState {
  constructor(file){
    this.storage=new SqlState(file);
    this.keyFile=path.join(path.dirname(file),'owner-state.key');
  }
  get revision(){return this.storage.revision}
  seal(state,revision){
    const {pending,log,...owner}=state;
    if(!owner.peers||!owner.prefs||!Array.isArray(pending)||!Array.isArray(log))
      throw Error('授权数据无法核验，已保留原始记录。');
    const prefix=context(revision,pending,log);
    this.key??=ownerKey(this.keyFile,true);
    const pack=(slot,value)=>encrypt(this.key,prefix+slot,value);
    return {encoding:schema,owner:pack('owner',owner),
      pending:pending.map((p,i)=>pack('pending/'+i,p)),log:log.map((e,i)=>pack('log/'+i,e))};
  }
  write(state){this.storage.write(this.seal(state,this.revision+1),this.revision)}
  read(){
    // Legacy JSON enters SQLite already encrypted. Upgrade pre-existing database rows on first open.
    const data=this.storage.read(undefined,raw=>this.seal(JSON.parse(raw),1));
    if(data===undefined)return;
    if(data?.encoding===undefined&&data?.peers&&data?.prefs){
      this.write(data);
      return data;
    }
    try {
      if(data.encoding!==schema)throw Error();
      this.key??=ownerKey(this.keyFile,false);
      const prefix=context(this.revision,data.pending,data.log);
      const open=(slot,value)=>decrypt(this.key,prefix+slot,value);
      return {...open('owner',data.owner),pending:data.pending.map((p,i)=>open('pending/'+i,p)),
        log:data.log.map((e,i)=>open('log/'+i,e))};
    } catch {
      throw Error('授权记录未通过验证。请核对同一数据目录的数据库和 owner-state.key，现有记录未重置。');
    }
  }
}

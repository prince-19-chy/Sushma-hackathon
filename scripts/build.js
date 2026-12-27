const fs=require('node:fs');const path=require('node:path');const zlib=require('node:zlib');const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.join(root,'dist'),src=path.join(root,'extension');
const url=(process.env.SUPABASE_URL||'').replace(/\/$/,'');
const key=process.env.SUPABASE_PUBLISHABLE_KEY||'';
if((url||key)&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)))throw Error('Set a Supabase project URL and publishable key (never a secret key).');
const base=(process.env.PUBLIC_BASE_URL||process.env.RENDER_EXTERNAL_URL||'https://shivax-api.onrender.com').replace(/\/$/,'');
if(!/^https:\/\/[a-z0-9.-]+$/.test(base))throw Error('PUBLIC_BASE_URL must be a HTTPS origin');
fs.rmSync(out,{recursive:true,force:true});fs.cpSync(path.join(root,'website'),out,{recursive:true});fs.mkdirSync(path.join(out,'downloads'));
const runtimeDirs=['engine','audio','fonts','icons'];const runtimeFiles=['manifest.json','background.js','content.js','interceptor.js','popup.html','popup.js','popup.css','player.html','player.js','account.html','account.js','account.css','blocked.html','blocked.js','blocklist.html','blocklist.js','block.css'];
const files=[];
function add(relative){const full=path.join(src,relative);if(fs.statSync(full).isDirectory()){for(const f of fs.readdirSync(full).sort())add(relative+'/'+f);return;}let data=fs.readFileSync(full);if(relative==='engine/cloud-config.js')data=Buffer.from('const SHIVAXCloudConfig = Object.freeze('+JSON.stringify({url,key})+');\n');if(relative==='engine/hosted-client.js')data=Buffer.from(data.toString().replace("'https://shivax-api.onrender.com'",JSON.stringify(base)));files.push({name:relative,data});}
[...runtimeDirs,...runtimeFiles].forEach(add);
function crc32(data){let c=0xffffffff;for(const b of data){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
const parts=[],central=[];let offset=0;
for(const f of files){const name=Buffer.from(f.name),compressed=zlib.deflateRawSync(f.data,{level:9}),crc=crc32(f.data);const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt16LE(0x21,12);local.writeUInt32LE(crc,14);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(f.data.length,22);local.writeUInt16LE(name.length,26);parts.push(local,name,compressed);const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(8,10);c.writeUInt16LE(0x21,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(compressed.length,20);c.writeUInt32LE(f.data.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);central.push(c,name);offset+=local.length+name.length+compressed.length;}
const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
const archive=Buffer.concat([...parts,directory,end]);const version=JSON.parse(fs.readFileSync(path.join(src,'manifest.json'))).version;
fs.writeFileSync(path.join(out,'downloads','SHIVAX-'+version+'.zip'),archive);fs.writeFileSync(path.join(out,'downloads','release.json'),JSON.stringify({version,sha256:crypto.createHash('sha256').update(archive).digest('hex'),cloudConfigured:!!url},null,2));
console.log('Release built:',files.length,'files,',archive.length,'bytes; cloud configured:',!!url);

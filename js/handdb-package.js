// Read only selected entries in memory. No archive paths are written to disk.
export function openPackage(buffer){
  const view=new DataView(buffer),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const fail=()=>{throw Error('遊玩包不是支援的 ZIP 格式')};
  let end=buffer.byteLength-22;
  for(;end>=Math.max(0,buffer.byteLength-65557);end--)
    if(u32(end)===0x06054b50&&end+22+u16(end+20)===buffer.byteLength)break;
  if(end<0||u32(end)!==0x06054b50||u16(end+4)||u16(end+6)||u16(end+10)>2000)fail();
  let p=u32(end+16);
  const files=[];
  for(let i=0;i<u16(end+10);i++){
    if(p+46>end||u32(p)!==0x02014b50)fail();
    const name=new TextDecoder().decode(new Uint8Array(buffer,p+46,u16(p+28)));
    const entry={name,offset:u32(p+42),size:u32(p+24),length:u32(p+20),method:u16(p+10),crc:u32(p+16)};
    if(!name.startsWith('__MACOSX/')&&!/(^|\/)\._/.test(name))files.push(entry);
    p+=46+u16(p+28)+u16(p+30)+u16(p+32);
  }
  async function extract(file,limit){
    const i=file.offset;
    if(file.size>limit||u32(i)!==0x04034b50||(u16(i+6)&1)||![0,8].includes(file.method))fail();
    const start=i+30+u16(i+26)+u16(i+28);
    if(start+file.length>end)fail();
    let stream=new Blob([new Uint8Array(buffer,start,file.length)]).stream();
    if(file.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
    const reader=stream.getReader(),out=new Uint8Array(file.size);
    let pos=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(pos+value.length>out.length){await reader.cancel();fail()}
      out.set(value,pos);pos+=value.length;
    }
    if(pos!==file.size)fail();
    const table=Uint32Array.from({length:256},(_,v)=>{
      for(let k=0;k<8;k++)v=(v>>>1)^((v&1)?0xedb88320:0);
      return v;
    });
    let crc=-1;
    for(let j=0;j<out.length;j++)crc=table[(crc^out[j])&255]^(crc>>>8);
    if((~crc>>>0)!==file.crc)fail();
    return out;
  }
  const charts=files.filter(f=>/\.ugc$/i.test(f.name));
  if(!charts.length)throw Error('遊玩包中沒有 .ugc 譜面');
  return {
    charts,
    text:async file=>new TextDecoder().decode(await extract(file,4*1024*1024)),
    async audio(text){
      const bgm=text.match(/^@BGM\t([^\r\n]+)/m)?.[1]?.split(/[\\/]/).pop()?.toLowerCase();
      const tracks=files.filter(f=>/\.(mp3|ogg|wav)$/i.test(f.name));
      const match=tracks.find(f=>f.name.split('/').pop().toLowerCase()===bgm)??(tracks.length===1?tracks[0]:null);
      if(!match)return null;
      const ext=match.name.split('.').pop().toLowerCase();
      return new Blob([await extract(match,100*1024*1024)],{type:'audio/'+(ext==='mp3'?'mpeg':ext)});
    }
  };
}

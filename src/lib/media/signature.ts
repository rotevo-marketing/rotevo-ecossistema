// Assinatura (magic bytes) dos formatos aceitos. Compartilhada pelo envio intermediado e pelo envio direto.
export function fileSignature(bytes:Uint8Array,mime:string){
 if(mime==="image/png")return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 if(mime==="image/jpeg")return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==="image/webp")return String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
 if(mime==="video/mp4")return String.fromCharCode(...bytes.slice(4,8))==="ftyp";
 if(mime==="video/webm")return [0x1A,0x45,0xDF,0xA3].every((v,i)=>bytes[i]===v);
 return mime==="application/pdf"&&String.fromCharCode(...bytes.slice(0,5))==="%PDF-";
}

export function routeExcerpt(lines,maxChars=180,maxLines=3,separator=' '){
    const parts=[];
    let indentToSkip=null;
    for(const line of lines.slice(1)){
      const raw=(line.text||'').trimEnd();
      if(!raw.trim())continue;
      const indent=raw.length-raw.trimStart().length;
      if(indentToSkip!==null&&indent>indentToSkip)continue;
      indentToSkip=null;
      const text=raw.trim();
      if(/^(code|table):/.test(text)){indentToSkip=indent;continue;}
      if(/^(?:質問|回答|ChatGPT)[：:]?$/.test(text)||/^\[?(?:https?:\/\/|\/files\/)\S+\]?$/.test(text)||/^\[[^\]]+\.icon\]$/i.test(text))continue;
      const clean=text.replace(/\[\[([^\[\]]+)\]\]/g,'$1').replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g,'$1').replace(/\[([^\[\]]+?)\s+https?:\/\/[^\s\]]+\]/g,'$1').replace(/\[(?:[*/_~-]+\s+)?([^\[\]]+)\]/g,'$1').trim();
      if(clean)parts.push(clean);
      if(parts.length>=maxLines||(maxChars!==Infinity&&parts.join(separator).length>=maxChars))break;
    }
    const result=parts.join(separator);
    return result.length>maxChars?result.slice(0,maxChars-1)+'…':result;
  }

// Llama al asistente de escritura (función ai-assist de Supabase). La clave de Claude nunca pasa por el navegador.
export async function askAI(db,payload){
 const {data,error}=await db.functions.invoke('ai-assist',{body:payload});
 if(error){
   let msg='No se pudo conectar con el asistente de IA.';
   if(error.name==='FunctionsFetchError'||error.name==='FunctionsRelayError')msg='El asistente de IA todavía no está instalado (falta publicar la función ai-assist en Supabase).';
   try{const j=await error.context?.json?.();if(j?.error)msg=j.error}catch{}
   throw Error(msg);
 }
 return Array.isArray(data?.blocks)?data.blocks:[];
}

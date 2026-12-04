// Preserve selected File objects while a local project is still a draft.
async function files(mode, action) {
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('benchmate-materials',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('files');
    open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
  });
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('files',mode), req=action(tx.objectStore('files'));
      tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);
    });
  } finally {db.close();}
}
export const putFile=(id,file)=>files('readwrite',store=>store.put(file,id));
export const getFile=id=>files('readonly',store=>store.get(id));
export const dropFile=id=>files('readwrite',store=>store.delete(id));

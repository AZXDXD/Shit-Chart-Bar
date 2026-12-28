import {parseUGC,plan} from './handdb-plan.js';
self.onmessage=({data})=>{
  try{self.postMessage({events:plan(parseUGC(data))})}
  catch(e){self.postMessage({error:e.message})}
};

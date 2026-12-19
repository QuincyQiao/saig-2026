import { SqlState } from '../sqlite-store.mjs';

// Link the revision used for pricing to the revision that receives the order.
export function openState(owner, file, persist) {
  if (!persist || !file) return;
  owner.store=new SqlState(file);
  return owner.store.read();
}

export function writeState(owner,value,guard) {
  if (!owner.store) owner.store=new SqlState(owner.stateFile);
  owner.store.write(value,undefined,guard ? [guard] : []);
}

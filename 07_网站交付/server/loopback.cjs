// All project listeners stay behind the authenticated gateway, including apps
// which hard-code a LAN bind for their local exhibition mode.
const net=require('node:net');
const start=net.Server.prototype.listen;
net.Server.prototype.listen=function(...args){
  const cb=typeof args.at(-1)==='function'?args.at(-1):undefined;
  return start.call(this,{port:Number(process.env.PORT),host:'127.0.0.1'},cb);
};

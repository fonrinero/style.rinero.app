'use strict';
const crypto=require('node:crypto');
// Bound queued password work without imposing a shared timed account lockout.
function createPasswordWork(scrypt=crypto.scrypt,maximum=16){
 let pending=0;
 return function(password,salt,length,callback){
  if(pending>=maximum){callback(Object.assign(new Error('Sign-in is busy. Please try again shortly.'),{status:429}));return;}
  pending++;
  try{scrypt(password,salt,length,(error,key)=>{pending--;callback(error,key)})}catch(error){pending--;callback(error)}
 };
}
module.exports={createPasswordWork};

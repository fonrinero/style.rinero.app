'use strict';
function browseAudience(params) {
  const audience=params.get('audience')||'all', kids=params.get('kids')||'0';
  if(!['men','women','all'].includes(audience)||!['0','1'].includes(kids))throw Object.assign(new Error('Choose Men, Women or Kids.'),{status:400});
  const value=params.get('child_age');const age=value===null||value===''?null:Number(value);
  if(age!==null&&(!/^\d{1,2}$/.test(value)||!Number.isInteger(age)||age<0||age>17))throw Object.assign(new Error('Enter a child’s age between 0 and 17.'),{status:400});
  return {audience,kids:kids==='1',age};
}
function audienceFlags(service){return {men:service.allow_men==null?service.audience!=='women':Number(service.allow_men)===1,women:service.allow_women==null?service.audience!=='men':Number(service.allow_women)===1,kids:Number(service.children_allowed)===1}}
function audienceWhere({audience,kids,age},service='s',business='b') {
 if(kids)return {sql:`${business}.accepts_children=1 AND ${service}.children_allowed=1${age===null?'':` AND (${business}.minimum_child_age IS NULL OR ${business}.minimum_child_age<=?)`}`,args:age===null?[]:[age]};
 const men=`COALESCE(${service}.allow_men,${service}.audience IN ('men','all'))`,women=`COALESCE(${service}.allow_women,${service}.audience IN ('women','all'))`;
 return audience==='all'?{sql:`(${men}=1 OR ${women}=1)`,args:[]}:{sql:`(CASE WHEN ?='men' THEN ${men} ELSE ${women} END)=1`,args:[audience]};
}
function profileServiceError(service,profile){
 const child=profile.age!==null&&profile.age<18,flags=audienceFlags(service);
 if(child){if(!service.accepts_children||!flags.kids||(service.minimum_child_age!==null&&profile.age<service.minimum_child_age))return 'This shop does not offer this service for the child’s age.';if(service.allow_men!=null||service.allow_women!=null)return null;}
 if(!child&&!flags.men&&!flags.women)return 'This service is only available to children.';
 if((profile.gender==='male'&&!flags.men)||(profile.gender==='female'&&!flags.women))return 'This service is not listed for the selected customer profile.';
 return null;
}
module.exports={browseAudience,audienceWhere,profileServiceError,audienceFlags};

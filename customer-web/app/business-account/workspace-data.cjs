'use strict';
const arrays={Overview:['byService','byProfessional'],Reports:['byService','byProfessional'],Calendar:['bookings'],Customers:['customers'],Payments:['payments','payouts'],Loyalty:['programs','requests','completed','accounts'],Listings:['listings'],Activity:['events']};
function panelKey(business,tab,from,to){return JSON.stringify([business,tab,from,to])}
function visiblePanel(state,key){return state?.key===key?state.data:null}
function validatePanel(tab,data){if(data===null)return null;if(!data||typeof data!=='object'||(arrays[tab]||[]).some(key=>!Array.isArray(data[key])))throw new Error(`The ${tab.toLowerCase()} section returned an unexpected response. Try again.`);return data}
function validateOverview(data,business){const lists=['locations','services','team','resources','schedules','exceptions','assignments','memberships','notifications'];if(!data||data.business?.id!==business||lists.some(key=>!Array.isArray(data[key]))||!data.checklist||typeof data.checklist!=='object'||!data.preferences||typeof data.preferences!=='object')throw new Error('The business workspace returned an unexpected response. Try loading it again.');return data}
module.exports={panelKey,visiblePanel,validatePanel,validateOverview};

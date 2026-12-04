/* Brand ID event backend. Deploy as an Apps Script web app, execute as the owner.
 * Keep the spreadsheet private. Event responses never expose Zoom URLs or bookings.
 * This MVP requires production-grade abuse protection before public launch. */
const SHEET_ID = '1AGkYLZ2wcqLMNvH7rbMtz-MDD054lCIk49qdaoZSdJU';
const TZ = 'Africa/Johannesburg';
function output(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function clean(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
// Prevent spreadsheet formula execution from user-supplied fields.
function safe(v) { const s = String(v); return /^[\s]*[=+\-@]/.test(s) ? "'" + s : s; }
function rows(name) {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(name), range = sheet.getDataRange();
  const shown = range.getDisplayValues(), raw = range.getValues();
  if (name === 'Events') for (let i=1; i<shown.length; i++) {
    if (raw[i][3] instanceof Date) shown[i][3] = Utilities.formatDate(raw[i][3], TZ, 'yyyy-MM-dd');
    if (raw[i][4] instanceof Date) shown[i][4] = Utilities.formatDate(raw[i][4], TZ, 'HH:mm');
  }
  return shown.slice(1);
}
function validEvent(r) {
  const price = Number(r[8]), cap = Number(r[9]);
  return r[1].trim().toUpperCase() === 'YES' && r[0] && r[2] && /^\d{4}-\d{2}-\d{2}$/.test(r[3]) && /^\d{2}:\d{2}$/.test(r[4]) && r[8].trim() !== '' && Number.isFinite(price) && price >= 0 && Number.isInteger(cap) && cap > 0 && !isNaN(Date.parse(r[3]+'T'+r[4]+':00+02:00')) && Date.parse(r[3]+'T'+r[4]+':00+02:00') > Date.now();
}
function doGet() {
  try {
    const events = rows('Events').filter(validEvent).map(r => ({id:r[0],title:r[2],date:r[3],time:r[4],description:r[5],speaker:r[6],poster:/^https:\/\//i.test(r[7]) ? r[7] : '',price:Number(r[8]),capacity:Number(r[9])}));
    return output({ok:true,events:events});
  } catch (err) { return output({ok:false,error:'Events are temporarily unavailable.'}); }
}
function doPost(e) {
  let lock;
  try {
    const d = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (d.website) return output({ok:true});
    const id=clean(d.event_id,100), name=clean(d.name,100), email=clean(d.email,254), business=clean(d.business,150);
    if (!id || !name || /[\r\n]/.test(name+email+business) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) return output({ok:false,error:'Please check your name and email address.'});
    lock=LockService.getScriptLock(); lock.waitLock(20000);
    const matches=rows('Events').filter(r => r[0] === id && validEvent(r));
    if(matches.length !== 1) return output({ok:false,error:'This event is unavailable. Please refresh and try again.'});
    const event=matches[0];
    if(Number(event[8]) !== 0) return output({ok:false,error:'Paid bookings are not available yet.'});
    if(!/^https:\/\//i.test(event[10])) return output({ok:false,error:'Bookings are not open yet. Please check back soon.'});
    const bookings=rows('Bookings');
    if(bookings.some(r => r[2]===id && r[5].toLowerCase()===email.toLowerCase() && r[7]==='Confirmed')) return output({ok:false,error:'This email is already registered for this event.'});
    if(bookings.filter(r => r[2]===id && r[7]==='Confirmed').length >= Number(event[9])) return output({ok:false,error:'Sorry, this event is fully booked.'});
    const sheet=SpreadsheetApp.openById(SHEET_ID).getSheetByName('Bookings');
    const bookingId=Utilities.getUuid();
    sheet.appendRow([bookingId,Utilities.formatDate(new Date(),TZ,'yyyy-MM-dd HH:mm:ss'),safe(id),safe(event[2]),safe(name),safe(email),safe(business),'Confirmed','Pending']);
    const row=sheet.getLastRow(); SpreadsheetApp.flush();
    let sent=false;
    try {
      MailApp.sendEmail({to:email,subject:'Your Brand ID event booking: '+event[2],body:'Hi '+name+',\n\nYour spot is confirmed for '+event[2]+'.\n\nDate: '+event[3]+'\nTime: '+event[4]+' SAST\nJoin on Zoom: '+event[10]+'\n\nWe look forward to seeing you.\n\nBrand ID'});
      sheet.getRange(row,9).setValue('Sent'); sent=true;
    } catch(mailError) { sheet.getRange(row,9).setValue('Failed - follow up manually'); }
    return output({ok:true,email_sent:sent});
  } catch (err) { return output({ok:false,error:'Booking could not be completed. Please try again.'}); }
  finally { if(lock && lock.hasLock()) lock.releaseLock(); }
}

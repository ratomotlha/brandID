const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#nav');
menu.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-label', 'Open menu');
}));
document.querySelector('#year').textContent = new Date().getFullYear();
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
  }), { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
} else document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));

const progress = document.querySelector('.scroll-progress');
const header = document.querySelector('.header');
let ticking = false;
function updateScroll() {
  const distance = document.documentElement.scrollHeight - window.innerHeight;
  progress.style.transform = `scaleX(${distance > 0 ? window.scrollY / distance : 0})`;
  header.classList.toggle('scrolled', window.scrollY > 30);
  ticking = false;
}
window.addEventListener('scroll', () => {
  if (!ticking) { requestAnimationFrame(updateScroll); ticking = true; }
}, { passive: true });
updateScroll();

const contactForm = document.querySelector('#contact-form');
if (contactForm) {
  contactForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;
    const button = contactForm.querySelector('button[type="submit"]');
    const status = document.querySelector('#form-status');
    const data = Object.fromEntries(new FormData(contactForm).entries());
    button.disabled = true;
    button.textContent = 'Sending…';
    status.textContent = '';
    try {
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Unable to send your message.');
      contactForm.reset();
      status.textContent = 'Thank you! Your message has been sent to Brand ID.';
      status.className = 'form-status success';
    } catch (error) {
      status.textContent = error.message || 'Unable to send your message. Please try again or email us directly.';
      status.className = 'form-status error';
    } finally {
      button.disabled = false;
      button.innerHTML = 'Send message <span aria-hidden="true">↗</span>';
    }
  });
}

const eventsList = document.querySelector('#events-list');
const bookingDialog = document.querySelector('#booking-dialog');
if (eventsList && bookingDialog) {
  const bookingForm = document.querySelector('#booking-form');
  const bookingStatus = document.querySelector('#booking-status');
  const text = (tag, cls, value) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = value; return e; };
  const safePoster = value => { try {
    const u = new URL(value, window.location.href);
    if (!(u.protocol === 'https:' || u.origin === window.location.origin)) return '';
    if (u.hostname === 'drive.google.com') {
      const match = u.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (match) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(match[1])}&sz=w1200`;
    }
    return u.href;
  } catch { return ''; } };
  const openBooking = event => {
    bookingForm.reset(); bookingForm.elements.event_id.value = event.id; bookingForm.dataset.demo = event.demo ? 'true' : 'false';
    document.querySelector('#booking-event').textContent = `${event.demo ? 'DEMO ONLY — ' : ''}${event.title} · ${event.date} at ${event.time} SAST`;
    document.querySelector('.booking-privacy').textContent = event.demo ? 'This is a demonstration. Your details will not be saved or emailed and no real spot will be reserved.' : 'We’ll use your details to manage this booking and send your event information.';
    bookingStatus.textContent = ''; bookingStatus.className = 'form-status';
    bookingForm.querySelector('button[type=submit]').hidden = false;
    bookingDialog.showModal();
  };
  const renderEvent = event => {
    const card = text('article', 'event-card', '');
    const poster = safePoster(event.poster);
    if (poster) {
      const image = document.createElement('img'); image.className = 'event-poster'; image.src = poster; image.alt = `Poster for ${event.title}`; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => image.replaceWith(text('div','event-poster-placeholder','BRAND ID · EVENTS')));
      card.append(image);
    } else card.append(text('div','event-poster-placeholder','BRAND ID · EVENTS'));
    const body = text('div','event-card-body','');
    body.append(text('div','event-card-meta',`${event.demo ? 'SAMPLE EVENT · ' : ''}${event.date} · ${event.time} SAST`), text('h3','',event.title));
    if (event.speaker) body.append(text('p','',`Guest speaker: ${event.speaker}`));
    if (event.description) body.append(text('p','',event.description));
    body.append(text('div','event-price', Number(event.price) === 0 ? 'Free event' : `R ${Number(event.price).toFixed(2)}`));
    const btn = text('button','btn btn-dark',Number(event.price) === 0 ? 'Book your spot ↗' : 'Paid booking coming soon');
    btn.type='button'; btn.disabled=Number(event.price)!==0;
    if (!btn.disabled) btn.addEventListener('click',() => openBooking(event));
    body.append(btn); card.append(body); return card;
  };
  const showDemoEvents = () => {
    eventsList.append(text('div','events-demo-notice','DEMO EXAMPLES — The following events are examples, not real events. Sample bookings are simulated: no details are saved, no email is sent and no spot is reserved.'));
    [{id:'demo-free', demo:true, title:'A conversation for growth', date:'2027-12-15',time:'19:00',description:'A sample Coffee Culture session for entrepreneurs and small businesses.',speaker:'Guest speaker',poster:'assets/event-sample-free.svg',price:0},
     {id:'demo-paid', demo:true, title:'Build what’s next',date:'2027-12-22',time:'18:30',description:'An example of how a paid workshop could appear.',speaker:'Guest speaker',poster:'assets/event-sample-paid.svg',price:150}].forEach(event=>eventsList.append(renderEvent(event)));
  };
  fetch('/api/events', {cache:'no-store'}).then(r => r.json()).then(data => {
    eventsList.replaceChildren();
    if (!data.ok) eventsList.append(text('div','events-empty','The live events service is unavailable. The examples below are for demonstration only.'));
    else if (!Array.isArray(data.events) || !data.events.length) eventsList.append(text('div','events-empty','No published events right now. Preview the examples below.'));
    else { eventsList.append(text('div','events-live-label','PUBLISHED EVENTS FROM THE SPREADSHEET')); data.events.forEach(event => eventsList.append(renderEvent(event))); }
    showDemoEvents();
  }).catch(() => { eventsList.replaceChildren(text('div','events-empty','The live events service is unavailable. The examples below are for demonstration only.')); showDemoEvents(); });
  bookingDialog.querySelector('.dialog-close').addEventListener('click',() => bookingDialog.close());
  bookingForm.addEventListener('submit',async e => {
    e.preventDefault(); if (!bookingForm.reportValidity()) return;
    if (bookingForm.dataset.demo === 'true') { bookingStatus.textContent = 'Demo complete — no spot was reserved, no details were saved and no email was sent.'; bookingStatus.className = 'form-status success'; bookingForm.querySelector('button[type=submit]').hidden = true; return; }
    const button = bookingForm.querySelector('button[type=submit]'); button.disabled=true; button.textContent='Booking…'; bookingStatus.textContent='';
    try {
      const response = await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(bookingForm).entries()))});
      const data = await response.json();
      if(!response.ok || !data.ok) throw new Error(data.error || 'Booking could not be completed.');
      bookingStatus.textContent = data.email_sent ? 'Your spot is confirmed! Check your email for the Zoom link.' : 'Your spot is confirmed, but the email could not be sent. Please contact Brand ID for your Zoom link.';
      bookingStatus.className = 'form-status success'; button.hidden=true;
    } catch(err) { bookingStatus.textContent = err.message || 'Something went wrong. Please try again.'; bookingStatus.className='form-status error'; }
    finally { button.disabled=false; button.textContent='Confirm free booking ↗'; }
  });
}

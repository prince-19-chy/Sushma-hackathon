/* Injected only on explicit scan. Returns flags, never text or form values. */
(() => {
  const visible = element => !!element.getClientRects().length &&
    getComputedStyle(element).visibility !== 'hidden' && getComputedStyle(element).display !== 'none';
  const urgencyPattern = /(?:act now|immediate action required|account (?:will be|has been|is about to be) (?:suspended|blocked|closed|locked)|(?:verify|update|complete) (?:your )?(?:kyc|account) (?:now|immediately|within)|(?:claim|verify) (?:now|before it expires)|limited time (?:offer|remaining)|तुरुन्तै.*(?:खाता|केवाईसी)|खाता.*(?:बन्द|निलम्बन))/i;
  const timerPattern = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;
  const timerCue = /(?:countdown|expires in|time remaining|offer ends|समय बाँकी)/i;
  const text = (document.body?.innerText || '').slice(0, 80000).replace(/\s+/g,' ');
  const urgency = urgencyPattern.test(text);
  const countdown = timerPattern.test(text) && timerCue.test(text);
  let password = false, otp = false;
  for (const input of Array.from(document.querySelectorAll('input')).slice(0,300)) {
    if (!visible(input) || input.type === 'hidden') continue;
    if (input.type === 'password') password = true;
    // Attribute metadata only — never read input.value.
    const metadata = ['name','id','autocomplete','placeholder','aria-label'].map(a=> input.getAttribute(a)||'').join(' ');
    if (/(?:(?:^|[^a-z0-9])otp(?:$|[^a-z0-9])|one[-_ ]time[-_ ](?:code|password)|verification[-_ ]code|security[-_ ]code)/i.test(metadata)) otp = true;
  }
  // Only action-labelled links combined with urgency; ordinary external links are ignored.
  const root = host => {
    const parts = host.toLowerCase().replace(/\.$/,'').split('.');
    return parts.slice(/^(com|org|net|edu|gov)\.np$|^co\.(uk|in|nz|jp)$|^org\.uk$|^com\.au$/.test(parts.slice(-2).join('.')) ? -3 : -2).join('.');
  };
  let externalAction = false;
  if (urgency) for (const link of Array.from(document.querySelectorAll('a[href]')).slice(0,300)) {
    if (!visible(link) || !/(?:verify|update|claim|unlock|confirm)\s+(?:now|(?:your\s+)?(?:kyc|account|prize|reward|free data))/i.test((link.innerText || '').trim())) continue;
    try {
      const to = new URL(link.href);
      if (['https:','http:'].includes(to.protocol) && root(to.hostname) !== root(location.hostname)) { externalAction = true; break; }
    } catch {}
  }
  return { urgency, countdown, password, otp, externalAction };
})();

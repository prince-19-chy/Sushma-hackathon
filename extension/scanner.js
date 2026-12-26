const ShivaxScanner = {
  analyzeURL(url) {
    var results = {
      isHTTPS: false,
      isIP: false,
      isPunycode: false,
      hasExcessiveSubdomains: false,
      hasSuspiciousKeywords: false,
      hasSuspiciousPath: false,
      hasSuspiciousTLD: false,
      isShortener: false,
      isLong: false,
      hasSuspiciousChars: false,
      isKnownMalicious: false,
      isKnownSafe: false,
      details: []
    };

    var parsed;
    try {
      parsed = new URL(url);
    } catch (e) {
      results.details.push('Invalid URL');
      return results;
    }

    results.isHTTPS = parsed.protocol === 'https:';
    if (!results.isHTTPS) {
      results.details.push('Site does not use HTTPS encryption');
    }

    var hostname = parsed.hostname;

    // IP address
    var ipPattern = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (ipPattern.test(hostname)) {
      results.isIP = true;
      results.details.push('URL uses IP address instead of domain name');
    }

    // Punycode
    if (hostname.split('.').some(function(l) { return l.indexOf('xn--') === 0; })) {
      results.isPunycode = true;
      results.details.push('Domain uses Punycode encoding (possible homograph attack)');
    }

    // Excessive subdomains
    var subdomains = hostname.split('.');
    if (subdomains.length > 4) {
      results.hasExcessiveSubdomains = true;
      results.details.push('Excessive subdomains (' + subdomains.length + ' levels)');
    }

    // Suspicious TLD
    var rootDomain = ShivaxUtils.getRootDomain(hostname);
    var tld = '.' + hostname.split('.').pop();
    if (ShivaxConfig.SUSPICIOUS_TLDS.indexOf(tld.toLowerCase()) !== -1) {
      results.hasSuspiciousTLD = true;
      results.details.push('Suspicious TLD: ' + tld);
    }

    // URL shortener
    if (ShivaxConfig.SHORTENERS.indexOf(rootDomain.toLowerCase()) !== -1) {
      results.isShortener = true;
      results.details.push('URL shortener: ' + rootDomain);
    }

    // Known malicious
    var lowerHost = hostname.toLowerCase();
    if (ShivaxConfig.KNOWN_MALICIOUS.indexOf(lowerHost) !== -1 ||
        ShivaxConfig.KNOWN_MALICIOUS.indexOf(rootDomain.toLowerCase()) !== -1) {
      results.isKnownMalicious = true;
      results.details.push('KNOWN MALICIOUS DOMAIN');
    }

    // Known safe
    if (ShivaxConfig.KNOWN_SAFE.some(d=>lowerHost===d||lowerHost.endsWith('.'+d))) {
      results.isKnownSafe = true;
    }

    // Brand lookalike: edit distance one and literal brand plus deceptive suffix.
    const distance=(a,b)=>{let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];};
    const normalized=v=>v.toLowerCase().replace(/[-_]/g,'').replace(/0/g,'o').replace(/1/g,'l');
    const candidate=normalized(rootDomain.split('.')[0]);
    results.lookalikes=[];
    for(const brand of Object.values(ShivaxConfig.BRANDS||{})){
      if(brand.domains.some(d=>lowerHost===d||lowerHost.endsWith('.'+d)))continue;
      for(const d of brand.domains){
        const official=normalized(d.split('.')[0]);
        if(official.length>=4&&(distance(candidate,official)<=1||candidate.startsWith(official)&&/login|verify|secure|support|account|pay/.test(candidate.slice(official.length)))){results.lookalikes.push(brand.name);break;}
      }
    }
    if(results.lookalikes.length)results.details.push('Possible brand lookalike: '+results.lookalikes.join(', '));

    // Suspicious keywords
    if (!results.isKnownSafe) {
      for (var i = 0; i < ShivaxConfig.SUSPICIOUS_HOST_KEYWORDS.length; i++) {
        var kw = ShivaxConfig.SUSPICIOUS_HOST_KEYWORDS[i];
        if (lowerHost.split(/[.-]/).indexOf(kw) !== -1) {
          results.hasSuspiciousKeywords = true;
          results.details.push('Suspicious keyword in domain: "' + kw + '"');
          break;
        }
      }
    }

    // Suspicious paths
    var fullPath = parsed.pathname + parsed.search;
    for (var j = 0; j < ShivaxConfig.SUSPICIOUS_PATHS.length; j++) {
      if (ShivaxConfig.SUSPICIOUS_PATHS[j].test(fullPath)) {
        results.hasSuspiciousPath = true;
        results.details.push('Suspicious URL path pattern');
        break;
      }
    }

    // Long URL
    if (url.length > 200) {
      results.isLong = true;
      results.details.push('Unusually long URL (' + url.length + ' chars)');
    }

    // Suspicious chars
    var suspiciousCharPattern = /[%@#^~`|\\{}[\]<>]/;
    if (suspiciousCharPattern.test(hostname)) {
      results.hasSuspiciousChars = true;
      results.details.push('Suspicious characters in domain');
    }

    var encodedCount = (url.match(/%[0-9a-fA-F]{2}/g) || []).length;
    if (encodedCount > 5) {
      results.hasSuspiciousChars = true;
      results.details.push('Excessive URL encoding (' + encodedCount + ' sequences)');
    }

    return results;
  },

  // The main weighted scoring function
  getWeightedScore(urlAnalysis, pageAnalysis, backendData) {
    var score;
    var reasons = [];
    var positiveSignals = [];

    // ===== BASE SCORE =====
    // KNOWN SAFE domains get high base, everything else gets lower base
    if (urlAnalysis.isKnownSafe) {
      score = ShivaxConfig.BASE_SCORE_KNOWN_SAFE;
      positiveSignals.push('Known trusted domain (base score: ' + score + ')');
    } else if (urlAnalysis.isKnownMalicious) {
      score = 5;
      reasons.push('KNOWN MALICIOUS DOMAIN');
    } else {
      // Unknown domains get a penalty - we do NOT assume they are safe
      score = ShivaxConfig.BASE_SCORE_UNKOWN;
    }

    // ===== THREAT INTELLIGENCE (HIGHEST PRIORITY) =====
    if (backendData && backendData.available !== false) {
      // Safe Browsing
      if (backendData.safeBrowsing) {
        var sb = backendData.safeBrowsing;
        if (sb.listed && sb.threats) {
          sb.threats.forEach(function(t) {
            if (t.type === 'MALWARE') {
              score -= ShivaxConfig.SCORE.SAFE_BROWSING_MALWARE;
              reasons.push('Google Safe Browsing: MALWARE DETECTED (-' + ShivaxConfig.SCORE.SAFE_BROWSING_MALWARE + ')');
            } else if (t.type === 'SOCIAL_ENGINEERING') {
              score -= ShivaxConfig.SCORE.SAFE_BROWSING_SOCIAL_ENGINEERING;
              reasons.push('Google Safe Browsing: SOCIAL ENGINEERING / PHISHING (-' + ShivaxConfig.SCORE.SAFE_BROWSING_SOCIAL_ENGINEERING + ')');
            } else if (t.type === 'UNWANTED_SOFTWARE') {
              score -= ShivaxConfig.SCORE.SAFE_BROWSING_UNWANTED;
              reasons.push('Google Safe Browsing: UNWANTED SOFTWARE (-' + ShivaxConfig.SCORE.SAFE_BROWSING_UNWANTED + ')');
            } else {
              score -= 35;
              reasons.push('Google Safe Browsing: THREAT DETECTED (-35)');
            }
          });
        }
      }

      // PhishTank
      if (backendData.phishTank && backendData.phishTank.listed) {
        score -= ShivaxConfig.SCORE.PHISHTANK_LISTED;
        reasons.push('PhishTank: CONFIRMED PHISHING (-' + ShivaxConfig.SCORE.PHISHTANK_LISTED + ')');
      }

      // URLhaus
      if (backendData.urlhaus && backendData.urlhaus.listed) {
        score -= ShivaxConfig.SCORE.URLHAUS_LISTED;
        reasons.push('URLhaus: MALWARE DISTRIBUTION URL (-' + ShivaxConfig.SCORE.URLHAUS_LISTED + ')');
      }

      // VirusTotal
      if (backendData.virusTotal && backendData.virusTotal.listed) {
        var vtScore = backendData.virusTotal.malicious || 0;
        if (vtScore >= 5) {
          score -= 55;
          reasons.push('VirusTotal: ' + vtScore + ' engines flag as malicious (-55)');
        } else if (vtScore >= 1) {
          score -= 35;
          reasons.push('VirusTotal: ' + vtScore + ' engine(s) flag as malicious (-35)');
        }
        if (backendData.virusTotal.suspicious > 0) {
          score -= 15;
          reasons.push('VirusTotal: ' + backendData.virusTotal.suspicious + ' engine(s) flag as suspicious (-15)');
        }
      }

      // SSL
      if (backendData.ssl && backendData.ssl.available) {
        if (backendData.ssl.isSelfSigned) {
          score -= ShivaxConfig.SCORE.SSL_SELF_SIGNED;
          reasons.push('Self-signed SSL certificate (-' + ShivaxConfig.SCORE.SSL_SELF_SIGNED + ')');
        }
        if (backendData.ssl.isExpired) {
          score -= ShivaxConfig.SCORE.SSL_EXPIRED;
          reasons.push('SSL certificate expired (-' + ShivaxConfig.SCORE.SSL_EXPIRED + ')');
        }
        if (backendData.ssl.hostnameMatch === false) {
          score -= ShivaxConfig.SCORE.SSL_HOSTNAME_MISMATCH;
          reasons.push('SSL hostname mismatch (-' + ShivaxConfig.SCORE.SSL_HOSTNAME_MISMATCH + ')');
        }
      }

      if (backendData.ssl && backendData.ssl.available && backendData.ssl.authorized === false && !backendData.ssl.isSelfSigned && !backendData.ssl.isExpired && backendData.ssl.hostnameMatch) {
        score -= ShivaxConfig.SCORE.SSL_ISSUER_UNTRUSTED;
        reasons.push('Untrusted certificate issuer (-' + ShivaxConfig.SCORE.SSL_ISSUER_UNTRUSTED + ')');
      }

      // Domain age
      if (backendData.whois && backendData.whois.available && backendData.whois.ageDays !== null) {
        var age = backendData.whois.ageDays;
        if (age < 1) {
          score -= ShivaxConfig.SCORE.DOMAIN_AGE_1D;
          reasons.push('Domain registered TODAY (-' + ShivaxConfig.SCORE.DOMAIN_AGE_1D + ')');
        } else if (age < 7) {
          score -= ShivaxConfig.SCORE.DOMAIN_AGE_7D;
          reasons.push('Domain less than 7 days old (-' + ShivaxConfig.SCORE.DOMAIN_AGE_7D + ')');
        } else if (age < 30) {
          score -= ShivaxConfig.SCORE.DOMAIN_AGE_30D;
          reasons.push('Domain less than 30 days old (-' + ShivaxConfig.SCORE.DOMAIN_AGE_30D + ')');
        } else if (age < 90) {
          score -= ShivaxConfig.SCORE.DOMAIN_AGE_90D;
          reasons.push('Domain less than 90 days old (-' + ShivaxConfig.SCORE.DOMAIN_AGE_90D + ')');
        } else if (age > 730) {
          score += 3;
          positiveSignals.push('Domain is over 2 years old (+3)');
        }
        if (backendData.whois.hasPrivacyProtection) {
          score -= ShivaxConfig.SCORE.PRIVACY_PROTECTED;
          reasons.push('WHOIS privacy protection enabled (-' + ShivaxConfig.SCORE.PRIVACY_PROTECTED + ')');
        }
      }
    } else {
      reasons.push('Threat intelligence unavailable (not evidence of safety)');
    }

    // ===== URL SIGNALS =====
    if (!urlAnalysis.isHTTPS) {
      score -= ShivaxConfig.SCORE.NO_HTTPS;
      reasons.push('No HTTPS encryption (-' + ShivaxConfig.SCORE.NO_HTTPS + ')');
    }
    if (urlAnalysis.isIP) {
      score -= ShivaxConfig.SCORE.IP_ADDRESS;
      reasons.push('IP address used instead of domain (-' + ShivaxConfig.SCORE.IP_ADDRESS + ')');
    }
    if (urlAnalysis.isPunycode) {
      score -= ShivaxConfig.SCORE.PUNYCODE;
      reasons.push('Punycode domain (possible homograph) (-' + ShivaxConfig.SCORE.PUNYCODE + ')');
    }
    if (urlAnalysis.hasExcessiveSubdomains) {
      score -= ShivaxConfig.SCORE.EXCESSIVE_SUBDOMAINS;
      reasons.push('Excessive subdomains (-' + ShivaxConfig.SCORE.EXCESSIVE_SUBDOMAINS + ')');
    }
    if (urlAnalysis.hasSuspiciousTLD) {
      score -= ShivaxConfig.SCORE.SUSPICIOUS_TLD;
      reasons.push('Suspicious TLD (-' + ShivaxConfig.SCORE.SUSPICIOUS_TLD + ')');
    }
    if (urlAnalysis.isLong) {
      score -= ShivaxConfig.SCORE.LONG_URL;
      reasons.push('Unusually long URL (-' + ShivaxConfig.SCORE.LONG_URL + ')');
    }
    if (urlAnalysis.hasSuspiciousChars) {
      score -= ShivaxConfig.SCORE.ENCODED_CHARS;
      reasons.push('Suspicious characters in URL (-' + ShivaxConfig.SCORE.ENCODED_CHARS + ')');
    }
    if (urlAnalysis.isShortener) {
      score -= ShivaxConfig.SCORE.SHORTENER;
      reasons.push('URL shortener masks real destination (-' + ShivaxConfig.SCORE.SHORTENER + ')');
    }
    if (urlAnalysis.hasSuspiciousKeywords) {
      score -= ShivaxConfig.SCORE.SUSPICIOUS_KEYWORDS;
      reasons.push('Suspicious keyword in domain (-' + ShivaxConfig.SCORE.SUSPICIOUS_KEYWORDS + ')');
    }
    if (urlAnalysis.hasSuspiciousPath) {
      score -= ShivaxConfig.SCORE.SUSPICIOUS_PATH;
      reasons.push('Suspicious URL path (-' + ShivaxConfig.SCORE.SUSPICIOUS_PATH + ')');
    }

    // ===== PAGE ANALYSIS =====
    if (pageAnalysis) {
      // Hidden iframes
      if (pageAnalysis.hiddenIframes && pageAnalysis.hiddenIframes.length > 0) {
        score -= ShivaxConfig.SCORE.HIDDEN_IFRAMES;
        reasons.push('Hidden iframes detected (-' + ShivaxConfig.SCORE.HIDDEN_IFRAMES + ')');
      }

      // Obfuscated JS
      if (pageAnalysis.obfuscatedJS && pageAnalysis.obfuscatedJS.length > 0) {
        score -= ShivaxConfig.SCORE.OBFUSCATED_JS;
        reasons.push('Obfuscated JavaScript (-' + ShivaxConfig.SCORE.OBFUSCATED_JS + ')');
      }

      // Clipboard hijacking
      if (pageAnalysis.clipboardHijack) {
        score -= ShivaxConfig.SCORE.CLIPBOARD_HIJACK;
        reasons.push('Clipboard hijacking attempt (-' + ShivaxConfig.SCORE.CLIPBOARD_HIJACK + ')');
      }

      // Crypto miners
      if (pageAnalysis.cryptoMiners && pageAnalysis.cryptoMiners.length > 0) {
        score -= ShivaxConfig.SCORE.CRYPTO_MINER;
        reasons.push('Cryptocurrency miner detected (-' + ShivaxConfig.SCORE.CRYPTO_MINER + ')');
      }

      // Data exfiltration
      if (pageAnalysis.dataExfil && pageAnalysis.dataExfil.length > 0) {
        score -= ShivaxConfig.SCORE.DATA_EXFIL;
        reasons.push('Data exfiltration patterns (-' + ShivaxConfig.SCORE.DATA_EXFIL + ')');
      }

      // External form actions
      if (pageAnalysis.externalFormActions && pageAnalysis.externalFormActions.length > 0) {
        score -= ShivaxConfig.SCORE.FORM_SUBMITS_EXTERNALLY;
        reasons.push('Form submits to external domain (-' + ShivaxConfig.SCORE.FORM_SUBMITS_EXTERNALLY + ')');
      }

      // Password field on non-HTTPS
      if (pageAnalysis.hasPasswordField && !urlAnalysis.isHTTPS) {
        score -= ShivaxConfig.SCORE.PASSWORD_FIELD_NO_HTTPS;
        reasons.push('Password field on non-HTTPS page (-' + ShivaxConfig.SCORE.PASSWORD_FIELD_NO_HTTPS + ')');
      }

      // Brand mismatch
      if (pageAnalysis.brandMismatch) {
        score -= ShivaxConfig.SCORE.BRAND_MISMATCH;
        reasons.push('Brand impersonation: ' + pageAnalysis.brandMismatch.brand + ' (-' + ShivaxConfig.SCORE.BRAND_MISMATCH + ')');
      }

      // === NEW DECEPTIVE PATTERN DETECTION ===

      // Fake login pages on non-standard domains
      if (pageAnalysis.fakeLoginIndicators && pageAnalysis.fakeLoginIndicators.length > 0 && pageAnalysis.brandMismatch && !urlAnalysis.isKnownSafe) {
        score -= ShivaxConfig.SCORE.FAKE_LOGIN_PAGE;
        reasons.push('Login page on unknown domain (-' + ShivaxConfig.SCORE.FAKE_LOGIN_PAGE + ')');
      }

      // Urgency language
      if (pageAnalysis.urgencyLanguage && pageAnalysis.urgencyLanguage.length > 1 && pageAnalysis.hasPasswordField && !urlAnalysis.isKnownSafe) {
        var urgencyCount = Math.min(pageAnalysis.urgencyLanguage.length, 3);
        score -= ShivaxConfig.SCORE.URGENCY_LANGUAGE * urgencyCount;
        reasons.push('Urgency/manipulation language (' + urgencyCount + ' instances) (-' + (ShivaxConfig.SCORE.URGENCY_LANGUAGE * urgencyCount) + ')');
      }

      // Fake security badges
      if (pageAnalysis.fakeSecurityBadges && pageAnalysis.fakeSecurityBadges.length > 0 && pageAnalysis.hasPasswordField && !urlAnalysis.isKnownSafe) {
        score -= ShivaxConfig.SCORE.FAKE_SECURITY_BADGE;
        reasons.push('Fake security badges detected (-' + ShivaxConfig.SCORE.FAKE_SECURITY_BADGE + ')');
      }

      // Download prompts
      if (pageAnalysis.downloadPrompts && pageAnalysis.downloadPrompts.length > 0) {
        score -= ShivaxConfig.SCORE.DOWNLOAD_PROMPT;
        reasons.push('Download prompt detected (-' + ShivaxConfig.SCORE.DOWNLOAD_PROMPT + ')');
      }

      // Suspicious redirects
      if (pageAnalysis.suspiciousRedirects && pageAnalysis.suspiciousRedirects.length > 0) {
        score -= ShivaxConfig.SCORE.REDIRECT_CHAIN;
        reasons.push('Redirect to external domain (-' + ShivaxConfig.SCORE.REDIRECT_CHAIN + ')');
      }

      // Overlay popups
      if (pageAnalysis.overlayElements > 2) {
        score -= ShivaxConfig.SCORE.OVERLAY_POPUP;
        reasons.push('Multiple overlay/popup elements (-' + ShivaxConfig.SCORE.OVERLAY_POPUP + ')');
      }

      // Crypto wallet requests
      if (pageAnalysis.cryptoWalletRequests && pageAnalysis.cryptoWalletRequests.length > 0) {
        score -= ShivaxConfig.SCORE.CRYPTO_WALLET_CONNECT;
        reasons.push('Crypto wallet connection request (-' + ShivaxConfig.SCORE.CRYPTO_WALLET_CONNECT + ')');
      }

      // Base tag hijack
      if (pageAnalysis.baseTagHijack) {
        score -= 20;
        reasons.push('Base tag hijack detected (-20)');
      }

      // Keypress loggers
      if (pageAnalysis.keypressLoggers > 2) {
        score -= 10;
        reasons.push('Excessive keypress event listeners (-10)');
      }
    }

    // ===== POSITIVE SIGNALS =====
    if (urlAnalysis.isKnownSafe) {
      score += 5;
      positiveSignals.push('Recognized trusted domain (+5)');
    }

    if (reasons.length === 0 && !urlAnalysis.isKnownSafe) {
      score += ShivaxConfig.SCORE.NO_SUSPICIOUS_INDICATORS;
      positiveSignals.push('No suspicious indicators (+' + ShivaxConfig.SCORE.NO_SUSPICIOUS_INDICATORS + ')');
    }

    // Clamp
    if (urlAnalysis.lookalikes?.length) {score-=30; reasons.push('Possible brand lookalike: '+urlAnalysis.lookalikes.join(', ')+' (-30)');}
    if (backendData?.rdap?.available && !backendData.whois?.available && backendData.rdap.ageDays!==null && backendData.rdap.ageDays<30) {score-=20; reasons.push('RDAP registration less than 30 days old (-20)');}
    if (backendData?.redirects?.available) {
      const r=backendData.redirects;
      if(r.loop||r.downgrade){score-=25; reasons.push('Redirect loop or HTTPS downgrade (-25)');}
      else if(r.crossOrigin){score-=10; reasons.push('Cross-origin redirect chain (-10; can be legitimate)');}
    }
    if (backendData?.ssl?.isNotYetValid) {score-=20; reasons.push('TLS certificate not yet valid (-20)');}
    score = Math.max(0, Math.min(100, score));

    var level;
    if (score >= 90) level = 'VERY LOW RISK';
    else if (score >= 75) level = 'LOW RISK';
    else if (score >= 50) level = 'MODERATE RISK';
    else if (score >= 25) level = 'HIGH RISK';
    else level = 'CRITICAL RISK';

    return {
      score: score,
      level: level,
      reasons: reasons,
      positiveSignals: positiveSignals
    };
  }
};

if (typeof module !== 'undefined') {
  module.exports = ShivaxScanner;
}

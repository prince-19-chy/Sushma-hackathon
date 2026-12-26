const ShivaxAPI = {
  _workingUrl: null,
  _checked: false,

  // Try each API URL until one works
  async _findWorkingServer() {
    if (this._workingUrl) return this._workingUrl;

    var urls = ShivaxConfig.API_URLS;
    for (var i = 0; i < urls.length; i++) {
      try {
        var response = await fetch(urls[i] + '/health', {
          signal: AbortSignal.timeout(3000)
        });
        var data = await response.json();
        if (data.status === 'ok' && data.service === 'shivax') {
          this._workingUrl = urls[i];
          ShivaxConfig.API_URL = urls[i];
          return urls[i];
        }
      } catch (e) {
        // Try next URL
      }
    }
    this._workingUrl = null;
    return null;
  },

  async analyzeURL(url) {
    var serverUrl = this._workingUrl || await this._findWorkingServer();
    if (!serverUrl) {
      return { error: 'No server available', available: false };
    }

    try {
      var response = await fetch(serverUrl + '/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: (()=>{const u=new URL(url);u.search="";u.hash="";u.username="";u.password="";return u.href;})() }),
        signal: AbortSignal.timeout(30000)
      });

      if (!response.ok) {
        return { error: 'Server error', available: false };
      }

      var data = await response.json();
      return { ...data, available: true };
    } catch (err) {
      return { error: err.message, available: false };
    }
  },

  async checkServerHealth() {
    var serverUrl = this._workingUrl || await this._findWorkingServer();
    return serverUrl !== null;
  },

  // Combine local analysis with backend enrichment
  async fullAnalysis(url, localUrlAnalysis, localPageAnalysis) {
    var result = {
      url: url,
      domain: ShivaxUtils.extractDomain(url),
      local: {
        urlAnalysis: localUrlAnalysis,
        pageAnalysis: localPageAnalysis
      },
      backend: null,
      serverAvailable: false
    };

    // Try backend enrichment
    if (ShivaxConfig.ENABLE_BACKEND) {
      var backend = await this.analyzeURL(url);
      if (backend.available && !backend.error) {
        result.backend = backend;
        result.serverAvailable = true;
      }
    }

    // Calculate combined risk score
    result.riskResult = ShivaxScanner.getWeightedScore(
      localUrlAnalysis,
      localPageAnalysis,
      result.backend
    );

    return result;
  }
};

if (typeof module !== 'undefined') {
  module.exports = ShivaxAPI;
}

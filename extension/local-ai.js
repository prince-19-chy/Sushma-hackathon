// All model inference runs locally. Outputs are evidence-based risk indexes, NOT probabilities.
const ShivaxAI = (() => {
  const features=typeof module!=='undefined'?require('./ai-features'):ShivaxFeatures;
  const model=typeof module!=='undefined'?require('./ai-model'):ShivaxModel;
  function predict(u,p,f){
    const values=features.extract(u,p,f);
    const x=model.features.map(k=>Number(!!values[k]));
    function head(name){
      const h=model.heads[name];
      const score=Math.round(100/(1+Math.exp(-(h.bias+x.reduce((z,v,i)=>z+v*h.weights[i],0)))));
      const reasons=features.spec.map(([id,en,ne])=>({id,en,ne,weight:h.weights[model.features.indexOf(id)]})).filter(r=>values[r.id]&&r.weight>0.10).sort((a,b)=>b.weight-a.weight).slice(0,4);
      return {score,reasons};
    }
    const phishing=head('phishing'),download=head('download');
    // A score below threshold cannot establish safety. Model is advisory only.
    return {version:model.version,score:Math.max(phishing.score,download.score),phishing,download,scope:p||f?'URL + page/form':'URL only',experimental:true};
  }
  return {predict};
})();
if(typeof module!=='undefined')module.exports=ShivaxAI;

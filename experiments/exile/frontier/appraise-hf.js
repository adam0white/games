/*! Human Framework 5.3.0
MIT License

Copyright (c) 2026 Adam White

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
/*
 * fdlibm notices: e_exp.c (Sun 2004); e_log.c, k_cos.c, k_sin.c and e_rem_pio2.c (Sun 1993).
 * Sources: https://netlib.org/fdlibm/ and FreeBSD lib/msun/src/e_exp.c.
 * ====================================================
 * Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved.
 *
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 *
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
var E=(e,t,s)=>Number.isNaN(e)||e<t?t:e>s?s:e;function _(e){if(typeof e!="string"||!e||e.normalize("NFC")!==e||["__proto__","prototype","constructor"].includes(e))throw new RangeError("Expected a valid identifier")}function A(e,t=0){if(!Number.isFinite(e)||e<t||e>1)throw new RangeError("Experience value out of range")}var R=36e5,k=168*R,x=e=>Number.isSafeInteger(e)&&e>0&&e<=1e6,j=(e,t,s)=>Number.isSafeInteger(e)&&e<=t&&t-e<=s;function B(e){let t=1+e/k;return 1/(t*t)}var v=e=>Math.round(e*100)/100||e;function F(e){if(typeof e!="string"||e.length>128)return!1;try{return _(e),!0}catch{return!1}}var I=(e,t)=>(e===void 0||e===t)&&x(t)?t:0;function O(e,t,s){let n=new Map;for(let r of e.notes??[]){if(!F(r?.site)||r.site===e.site||r.via!==void 0&&r.via!=="seen")continue;let f=r[t],{units:a=1}=r;if(f===void 0||!x(a)||!j(r.at,e.now,k))continue;let i=n.get(r.site);i&&r.at<i.at||((!i||r.at>i.at)&&(i={at:r.at},n.set(r.site,i)),a===1&&(i.unit=I(i.unit,f)),a===s&&(i.lot=I(i.lot,f)))}return n}function y(e,t,s){let n=[];for(let u of e.values()){let l=u[s];l&&u.unit!==0&&n.push({total:l,at:u.at})}n.sort((u,l)=>u.total-l.total||u.at-l.at);let r=n[0],f=n.at(-1),a=n[n.length-1>>1],i=n[n.length>>1];if(!r||!f||!a||!i)return null;let w=(a.total+i.total)/2,c=0,o=0,p=0;for(let u of n){if(Math.abs(u.total-w)>.35*w)continue;let l=B(t-u.at);c+=u.total*l,o+=l,p++}return p<2||o<1?null:{typical:v(c/o),low:r.total,high:f.total,sites:p}}function G(e,t){let s=e.total;if(!t||!e.site||e.available!==void 0&&e.available!==!0||s===void 0||!x(s))return null;let n=Math.round(100*t.typical),r=(e.side==="buy"?-1:1)*(s*100-n);return 10*r<=-n?"Bad":10*r<n?null:(e.side==="buy"?s<t.low:s>t.high)&&4*r>=n?"Best":"Good"}function U(e){if(!e.receipts?.length)return null;let t=new Map;for(let c of e.receipts){if(!F(c?.receipt)||!j(c.at,e.now,4*k))continue;let o=t.get(c.receipt);o===void 0?t.set(c.receipt,c):o&&(o.at!==c.at||o.kind!==c.kind||o.units!==c.units||o.cash!==c.cash||o.workMs!==c.workMs)&&t.set(c.receipt,null)}let{load:s=0,caution:n=0,skill:r=0}=e.workTerms??{},f=E(1-s-n-r,.8,1.7),a=e.hourValue,i=0,w=0;for(let c of[...t.keys()].sort()){let o=t.get(c);if(!o||!x(o.units)||o.cash!==0&&!x(o.cash)||!Number.isSafeInteger(o.workMs)||o.workMs<0||o.workMs>k||(o.kind==="buy"?!o.cash:o.kind!=="work"||!o.workMs))continue;let p=o.cash;if(o.workMs){if(a===void 0||!Number.isFinite(a)||a<=0||a>1e6)continue;p+=a*(o.workMs/R)*f}let u=Math.min(o.units,8)*B(e.now-o.at);i+=u,w+=p/o.units*u}return i<.25?null:{average:w/i,confidence:Math.min(.75,i/(i+3))}}function P(e){let{now:t,side:s,units:n=1,held:r=0,reserve:f=0}=e;if(!Number.isSafeInteger(t)||!x(n)||!["buy","sell","give","receive"].includes(s)||![r,f].every(d=>Number.isSafeInteger(d)&&d>=0))throw new RangeError("Invalid exchange");e.site!==void 0&&_(e.site);for(let d of[e.workTerms?.load,e.workTerms?.skill,e.workTerms?.caution,e.useTerms?.purpose])d!==void 0&&A(d,-1);for(let d of[e.notes,e.receipts])if(d!==void 0&&(!Array.isArray(d)||d.length>128))throw new RangeError("Expected up to 128 observations or receipts");let a=O(e,"buy",n),i=O(e,"sell",n),w=y(a,t,"unit"),c=y(i,t,"unit"),o=null;s==="buy"&&(o=n===1?w:y(a,t,"lot")),s==="sell"&&(o=n===1?c:y(i,t,"lot"));let p=G(e,o),u={grade:p,usual:o?v(o.typical/n):null,sites:o?.sites??0},l=U(e),b=w?.typical??c?.typical??u.usual,g=b??l?.average,M=E(e.useTerms?.purpose??0,-.28,.28),N=r<f,h=null;if(g!==void 0){let d=l?Math.min(l.average,1.5*g):g,D=g+(d-g)*(l?.confidence??0);h=v(Math.max(0,D+g*(M+(N?.5:0))))}let S=(s==="sell"||s==="give")&&f>0&&r-n<f,m=null;S?m="reserved":N?m="short":M>0?m="purpose":l&&b!==null&&h!==null&&(h<.9*b&&(m="easy"),h>1.1*b&&(m="costly"));let z=p==="Best"||p==="Good",T=(e.total??0)/n,C=S||h!==null&&(s==="buy"?(m==="easy"||M<0)&&T>h:(m==="costly"||m==="purpose")&&T<h);return{comparison:u,personal:{value:h,reason:m},label:z&&C?null:p}}export{P as appraiseExchange};

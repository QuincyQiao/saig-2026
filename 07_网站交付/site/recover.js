// Limit recovery to top-level competition pages. Never cache orders or replay writes.
if ('serviceWorker' in navigator && ['https://example.invalid','https://www.example.invalid'].includes(location.origin)) {
 navigator.serviceWorker.register('/saig26/fallback-sw.js',{scope:'/saig26/',updateViaCache:'none'}).catch(()=>{});
}

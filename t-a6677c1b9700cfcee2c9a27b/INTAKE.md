# Sending captures into the archive (same origin only)

Local only. No server, no network, no account. Works from any page on `https://jamesgillmedia.github.io`.

```html
<script src="/gj-previews/shared/archive-intake.js"></script>
<script>
  sendToArchive(blob, {
    source: 'photo blender',      // shows as "from: photo blender"
    capturedAt: Date.now(),
    role: 'layer',                // 'layer' | 'combined' | anything
    tags: ['blender', 'dusk'],
    title: 'Dusk layer', series: 'Blender', medium: 'Capture',
    category: 'Blender Captures', // groups items under a chip
    // video only: pass an MP4/WebM blob, plus optional
    duration: 2.0, poster: posterBlob
  }).then(r => console.log(r.ok));
</script>
```

- Writes to IndexedDB `archive-intake` (v1), store `queue`, then pings BroadcastChannel `archive-intake`.
- The archive drains the queue when it opens and live, sizes the image (grid thumb, screen image, original kept), names it `GillJames_Title_Series_YYYY-MM_Medium_##`, and removes it from the queue.
- Also registered as a Web Share Target, so the phone share sheet can send photos straight in.
- Not wired into any published ISO app build.
- Stable URL for the script: `/gj-previews/shared/archive-intake.js` (a copy also sits beside each archive build).

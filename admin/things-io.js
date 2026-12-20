// Read and write things.js data (CHANNELS + SUBCHANNELS) without touching the rest of the file.
(function (g) {
  const START = 'const CHANNELS = [';
  const END = '\n// =============================================================\n// Helpers';
  function split(text) {
    const a = text.indexOf(START), b = text.indexOf(END);
    if (a < 0 || b < 0 || b < a) throw new Error('things.js layout not recognised');
    return { head: text.slice(0, a), data: text.slice(a, b), tail: text.slice(b) };
  }
  function parseThings(text) {
    const { data } = split(text);
    const r = new Function(data + ';return [CHANNELS, typeof SUBCHANNELS !== "undefined" ? SUBCHANNELS : []]')();
    return { channels: r[0], subchannels: r[1] };
  }
  const key = k => /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
  const val = v => JSON.stringify(v);
  function block(b) {
    const parts = Object.keys(b).filter(k => b[k] !== undefined && b[k] !== null).map(k => key(k) + ': ' + val(b[k]));
    return '            { ' + parts.join(', ') + ' },';
  }
  function channel(c) {
    const out = ['    {'];
    Object.keys(c).forEach(k => { if (k !== 'blocks' && c[k] !== undefined && c[k] !== null) out.push('        ' + key(k) + ': ' + val(c[k]) + ','); });
    out.push('        blocks: [');
    (c.blocks || []).forEach(b => out.push(block(b)));
    out.push('        ]', '    },');
    return out.join('\n');
  }
  function serializeThings(text, channels, subchannels) {
    const { head, tail } = split(text);
    const data = 'const CHANNELS = [\n' + channels.map(channel).join('\n') + '\n];\n\n' +
      '// Sub-channels — accessible from within a parent channel block\n' +
      'const SUBCHANNELS = [\n' + subchannels.map(channel).join('\n') + '\n];\n';
    return head + data + tail;
  }
  g.ThingsIO = { parseThings, serializeThings };
})(typeof window !== 'undefined' ? window : globalThis);

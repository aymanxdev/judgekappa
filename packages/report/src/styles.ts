/**
 * Report styles, derived from the judgekappa design tokens: one purple accent,
 * four status hues tied to the kappa bands, monospace for every figure.
 */
export const STYLES = `
:root{
  --accent:#6c4ae6;--accent-strong:#4f2fbd;--accent-muted:#8f78ee;--accent-soft:#efeafe;--accent-veil:#f7f4ff;
  --ink-strong:#16131f;--ink:#2c2738;--ink-muted:#6a6480;--ink-faint:#9a95ab;
  --page:#fbfaff;--raised:#ffffff;--sunken:#f4f2fb;--border:#e5e1f0;--rule:#efecf8;
  --strong:#2f7d5f;--moderate:#3f6ba8;--weak:#8d6a1c;--poor:#a63b4a;
  --strong-soft:#e7f3ec;--poor-soft:#f8e9eb;--weak-soft:#f6efdd;--moderate-soft:#e6eef8;
  --sans:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;
  --mono:'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --shadow:0 1px 2px rgba(22,19,31,.04),0 8px 24px -16px rgba(22,19,31,.14);
}
*{box-sizing:border-box}
html{color-scheme:light}
body{margin:0;background:var(--page);color:var(--ink);font-family:var(--sans);font-size:15px;line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}a:hover{color:var(--accent-strong);text-decoration:underline}
.wrap{max-width:1120px;margin:0 auto;padding:32px 24px 64px}
header.top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:28px}
.brand{display:flex;align-items:center;gap:10px}
.brand b{font-family:var(--mono);font-weight:600;font-size:16px;letter-spacing:-.02em;color:var(--ink-strong)}
.pill{font-family:var(--mono);font-size:11px;color:var(--ink-muted);border:1px solid var(--border);background:var(--raised);border-radius:999px;padding:2px 8px}
.meta{margin-left:auto;font-family:var(--mono);font-size:12px;color:var(--ink-muted)}
h1{margin:0 0 4px;font-size:26px;line-height:1.2;letter-spacing:-.02em;font-weight:600;color:var(--ink-strong)}
h2{margin:0;font-size:16px;font-weight:600;color:var(--ink-strong)}
h3{margin:0;font-size:14px;font-weight:600;color:var(--ink-strong)}
.sub{font-family:var(--mono);font-size:12.5px;color:var(--ink-muted)}
.kicker{font-family:var(--mono);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent)}
.mono{font-family:var(--mono);font-variant-numeric:tabular-nums}
.muted{color:var(--ink-muted)}
.card{background:var(--raised);border:1px solid var(--border);border-radius:12px;padding:20px 22px}
section{margin-top:28px}
.stack{display:flex;flex-direction:column;gap:14px}

/* agreement table */
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--rule);vertical-align:middle}
th{font-family:var(--mono);font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-faint);font-weight:500;background:var(--page)}
td.num,th.num{text-align:right;font-family:var(--mono);font-variant-numeric:tabular-nums;white-space:nowrap}
tr.best td:first-child{font-weight:600}
.bar{display:block;height:8px;border-radius:2px;background:var(--rule);overflow:hidden;min-width:120px}
.bar > i{display:block;height:100%;border-radius:2px}
.band{font-family:var(--mono);font-size:10.5px;letter-spacing:.04em;text-transform:uppercase;border-radius:4px;padding:2px 6px;white-space:nowrap}
.band.strong{color:var(--strong);background:var(--strong-soft)}
.band.moderate{color:var(--moderate);background:var(--moderate-soft)}
.band.weak{color:var(--weak);background:var(--weak-soft)}
.band.poor{color:var(--poor);background:var(--poor-soft)}
.band.none{color:var(--ink-muted);background:var(--sunken)}
.c-strong{color:var(--strong)}.c-moderate{color:var(--moderate)}.c-weak{color:var(--weak)}.c-poor{color:var(--poor)}.c-none{color:var(--ink-muted)}
.bg-strong{background:var(--strong)}.bg-moderate{background:var(--moderate)}.bg-weak{background:var(--weak)}.bg-poor{background:var(--poor)}.bg-none{background:var(--ink-faint)}
.tablewrap{overflow-x:auto}

/* judge tabs */
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-top:28px}
.tab{font-family:var(--mono);font-size:13px;padding:7px 14px;border-radius:7px;border:1px solid var(--border);background:var(--raised);color:var(--ink-muted);cursor:pointer}
.tab[aria-selected=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.panel[hidden]{display:none}

/* tiles */
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(158px,1fr));gap:14px}
.tile{border:1px solid var(--border);border-radius:10px;padding:16px 18px;background:var(--raised)}
.tile .k{font-family:var(--mono);font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-muted)}
.tile .v{font-family:var(--mono);font-size:30px;font-weight:600;letter-spacing:-.02em;color:var(--ink-strong);margin:6px 0 2px;font-variant-numeric:tabular-nums;line-height:1.1}
.tile .s{font-size:12.5px;color:var(--ink-muted)}

.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(276px,1fr));gap:20px}
.cats{display:flex;flex-direction:column;gap:12px;margin-top:16px}
.cat{display:grid;grid-template-columns:96px minmax(0,1fr) 44px;align-items:center;gap:10px}
.cat .n{font-family:var(--mono);font-size:12.5px;color:var(--ink)}
.cat .bar{height:13px}
.cat .v{font-family:var(--mono);font-size:13px;font-weight:500;text-align:right;font-variant-numeric:tabular-nums}
.legend{margin-top:16px;padding-top:12px;border-top:1px solid var(--rule);display:flex;gap:14px;flex-wrap:wrap;font-family:var(--mono);font-size:11px;color:var(--ink-muted)}
.legend span{display:flex;align-items:center;gap:5px}
.legend i{width:9px;height:9px;border-radius:2px;display:block}

/* matrix */
.matrix{font-family:var(--mono);font-size:12.5px;font-variant-numeric:tabular-nums;display:grid;gap:5px;align-items:center;margin-top:16px}
.matrix .h{text-align:center;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-faint)}
.matrix .r{color:var(--ink-muted)}
.matrix .cell{text-align:center;padding:12px 0;border-radius:4px}
.matrix .t{text-align:right;color:var(--ink-muted)}
.matrix .tb{text-align:right;color:var(--ink-strong);font-weight:500}
.matrix .tc{text-align:center;color:var(--ink-muted)}
.note{margin:16px 0 0;padding-top:12px;border-top:1px solid var(--rule);font-size:13px;color:var(--ink-muted)}

/* disagreements */
.filters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:14px}
.filters input,.filters select{font:inherit;font-size:13.5px;padding:8px 12px;border:1px solid var(--border);border-radius:8px;background:var(--raised);color:var(--ink)}
.filters input{flex:1 1 200px;min-width:0}
.filters input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px rgba(108,74,230,.14)}
.filters select{font-family:var(--mono);font-size:13px}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.chip{border-radius:999px;padding:6px 12px;font-family:var(--mono);font-size:12px;cursor:pointer;border:1px solid var(--border);background:var(--raised);color:var(--ink-muted)}
.chip[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.rows{margin-top:14px;border:1px solid var(--border);border-radius:10px;overflow:hidden}
.rowhead,.row{display:grid;grid-template-columns:88px 96px 150px minmax(0,1fr) 56px;gap:8px;padding:12px 16px;align-items:start}
.rowhead{background:var(--page);border-bottom:1px solid var(--border);font-family:var(--mono);font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink-faint)}
.row{border-bottom:1px solid var(--sunken);background:var(--raised);font-size:13.5px}
.row:hover{background:var(--accent-veil)}
.row[hidden]{display:none}
.row .id{font-family:var(--mono);font-size:12.5px;color:var(--accent)}
.row .cat{display:block;font-family:var(--mono);font-size:12px;color:var(--ink-muted)}
.row .hj{font-family:var(--mono);font-size:12.5px;display:flex;gap:5px;align-items:center;flex-wrap:wrap}
.row .hj .arrow{color:var(--ink-faint)}
.row .why{color:var(--ink)}
.row .out{display:block;margin-top:3px;font-family:var(--mono);font-size:11.5px;color:var(--ink-faint);word-break:break-word}
.row .conf{font-family:var(--mono);font-size:12.5px;text-align:right;font-variant-numeric:tabular-nums}
.row details{margin-top:4px}
.row summary{cursor:pointer;font-family:var(--mono);font-size:11px;color:var(--accent)}
.row pre{white-space:pre-wrap;word-break:break-word;font-family:var(--mono);font-size:12px;background:var(--sunken);border-radius:6px;padding:10px 12px;margin:6px 0 0;max-height:320px;overflow:auto}
.empty{padding:36px 16px;text-align:center;font-size:13.5px;color:var(--ink-muted)}
.empty[hidden]{display:none}
.foot{padding:12px 16px;background:var(--page);font-family:var(--mono);font-size:11.5px;color:var(--ink-muted);display:flex;gap:14px;flex-wrap:wrap}
.rowscroll{overflow-x:auto}
.rowscroll > div{min-width:640px}

footer.end{margin-top:48px;padding-top:16px;border-top:1px solid var(--border);font-family:var(--mono);font-size:12px;color:var(--ink-faint);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.gate{margin-top:20px;border-radius:10px;padding:14px 18px;font-family:var(--mono);font-size:13px}
.gate.pass{background:var(--strong-soft);color:var(--strong)}
.gate.fail{background:var(--poor-soft);color:var(--poor)}
.gate ul{margin:8px 0 0;padding-left:18px}
@media print{.filters,.chips,.tabs{display:none}.panel[hidden]{display:block}body{background:#fff}}
@media (max-width:640px){.rowhead,.row{grid-template-columns:80px minmax(0,1fr)}.rowhead span:nth-child(n+3),.row > *:nth-child(n+3){grid-column:1 / -1}}
`;

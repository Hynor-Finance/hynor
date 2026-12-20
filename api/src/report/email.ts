/**
 * The monthly report as an HTML e-mail: the same sentences and numbers as the
 * page and the text version, laid out for mail clients (tables, inline
 * styles, no web fonts, no script). Pure, for the tests.
 *
 * The only image is the logo, a static file on the site without any tracking
 * parameter; with images blocked the header still reads "Hynor".
 */

import type { MonthlyReport } from "./report.ts";

const LOGO_URL = "https://usehynor.com/brand/email-logo.png";

const C = {
  page: "#eef2f6",
  card: "#ffffff",
  paper: "#fcfaf8",
  ink: "#061214",
  muted: "#5b6668",
  line: "#e6e9ec",
  petrol: "#002e36",
  deep: "#001a1f",
  lime: "#b6f23c",
  teal: "#00806f",
  down: "#b42318",
  warnBg: "#fff8e6",
  warnLine: "#f5d78a",
  warnInk: "#7a4a00",
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const br = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function brl(decimal: string): string {
  const negative = decimal.startsWith("-");
  const [whole = "0", fraction = ""] = decimal.replace("-", "").split(".");
  const grouped = BigInt(whole).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}R$ ${grouped},${fraction.padEnd(2, "0").slice(0, 2)}`;
}

function figureValue(figure: MonthlyReport["figures"][number]): string {
  return figure.unit === "brl" ? brl(figure.value) : `${figure.value.replace(".", ",")}%`;
}

function figureCell(figure: MonthlyReport["figures"][number]): string {
  const negative = figure.value.startsWith("-");
  const percent = figure.unit === "percent" ? Math.max(0, Math.min(100, Number(figure.value))) : null;
  const bar =
    percent === null
      ? ""
      : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;border-collapse:separate;"><tr>
          <td style="background:${C.lime};height:6px;border-radius:6px 0 0 6px;font-size:0;line-height:0;" width="${percent}%">&nbsp;</td>
          ${percent < 100 ? `<td style="background:${C.line};height:6px;border-radius:0 6px 6px 0;font-size:0;line-height:0;">&nbsp;</td>` : ""}
        </tr></table>`;
  return `<td valign="top" width="50%" style="padding:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};border:1px solid ${C.line};border-radius:14px;">
      <tr><td style="padding:16px 18px;">
        <div style="font:500 12px/16px ${FONT};color:${C.muted};">${esc(figure.label)}</div>
        <div style="font:600 22px/28px ${FONT};color:${negative ? C.down : C.ink};margin-top:6px;font-variant-numeric:tabular-nums;white-space:nowrap;">${esc(figureValue(figure))}</div>
        ${bar}
      </td></tr>
    </table>
  </td>`;
}

function figuresBlock(figures: MonthlyReport["figures"], appUrl: string): string {
  if (figures.length === 0) {
    return `<tr><td style="padding:8px 32px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};border:1px dashed ${C.line};border-radius:14px;">
        <tr><td style="padding:20px 22px;font:400 14px/21px ${FONT};color:${C.muted};">
          <strong style="color:${C.ink};font-weight:600;">Ainda não há números conferidos neste mês.</strong><br>
          Cadastre as contas e importe um extrato em <a href="${esc(appUrl)}/financas/contas" style="color:${C.teal};">Contas</a> para a Hynor começar a conferir.
        </td></tr>
      </table>
    </td></tr>`;
  }
  const rows: string[] = [];
  for (let i = 0; i < figures.length; i += 2) {
    const pair = figures.slice(i, i + 2);
    rows.push(`<tr>${pair.map(figureCell).join("")}${pair.length === 1 ? '<td width="50%" style="padding:6px;"></td>' : ""}</tr>`);
  }
  return `<tr><td style="padding:8px 26px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>
  </td></tr>`;
}

function workBlock(work: MonthlyReport["work"]): string {
  if (work.length === 0) return "";
  const items = work
    .map(
      (w) => `<tr>
        <td valign="top" width="30" style="padding:0 0 16px;">
          <div style="width:22px;height:22px;border-radius:11px;background:${C.lime};color:${C.deep};font:700 13px/22px ${FONT};text-align:center;">&#10003;</div>
        </td>
        <td valign="top" style="padding:1px 0 16px 6px;">
          <div style="font:600 14px/20px ${FONT};color:${C.ink};">${esc(w.title)}</div>
          <div style="font:400 14px/21px ${FONT};color:${C.muted};margin-top:2px;">${esc(w.text)}</div>
        </td>
      </tr>`,
    )
    .join("");
  return `<tr><td style="padding:28px 32px 0;">
    <div style="font:600 12px/16px ${FONT};color:${C.muted};letter-spacing:.06em;text-transform:uppercase;margin-bottom:14px;">O que a Hynor conferiu</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table>
  </td></tr>`;
}

/** The HTML version of the report e-mail. */
export function reportHtml(report: MonthlyReport, appUrl: string): string {
  const closed = report.status === "closed";
  const preheader = report.pending ?? report.scope;
  const pending = report.pending
    ? `<tr><td style="padding:24px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.warnBg};border:1px solid ${C.warnLine};border-radius:14px;">
          <tr><td style="padding:14px 18px;font:400 14px/21px ${FONT};color:${C.warnInk};">${esc(report.pending)}</td></tr>
        </table>
      </td></tr>`
    : "";
  const next = report.nextAction
    ? `<tr><td style="padding:12px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};border:1px solid ${C.line};border-left:4px solid ${C.lime};border-radius:12px;">
          <tr><td style="padding:16px 18px;">
            <div style="font:600 12px/16px ${FONT};color:${C.muted};letter-spacing:.06em;text-transform:uppercase;">Próxima ação</div>
            <div style="font:600 15px/22px ${FONT};color:${C.ink};margin-top:6px;">${esc(report.nextAction.title)}</div>
            <div style="font:400 14px/21px ${FONT};color:${C.muted};margin-top:2px;">${esc(report.nextAction.detail)}</div>
          </td></tr>
        </table>
      </td></tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Hynor · ${esc(report.title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${C.card};border-radius:24px;overflow:hidden;">
      <tr><td style="background:${C.deep};background-image:linear-gradient(135deg,${C.deep} 0%,${C.petrol} 100%);padding:28px 32px 30px;">
        <img src="${LOGO_URL}" width="109" height="32" alt="Hynor" style="display:block;border:0;outline:none;color:#fcfaf8;font:600 22px/32px ${FONT};">
        <div style="font:600 12px/16px ${FONT};color:${C.lime};letter-spacing:.08em;text-transform:uppercase;margin-top:28px;">Relatório do mês</div>
        <div style="font:600 30px/36px ${FONT};color:#fcfaf8;margin-top:6px;letter-spacing:-.01em;">${esc(report.title)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px;"><tr>
          <td style="background:${closed ? C.lime : "rgba(252,250,248,.12)"};color:${closed ? C.deep : "#fcfaf8"};border-radius:999px;padding:5px 12px;font:600 12px/16px ${FONT};">${closed ? "Fechado" : "Prévia"}</td>
          <td style="padding-left:12px;font:400 13px/16px ${FONT};color:rgba(252,250,248,.7);">Conferido até ${br(report.cutoff)}</td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:26px 32px 0;font:400 15px/23px ${FONT};color:${C.ink};">${esc(report.scope)}</td></tr>
      ${pending}
      ${figuresBlock(report.figures, appUrl)}
      ${workBlock(report.work)}
      ${next}
      <tr><td align="left" style="padding:28px 32px 8px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="background:${C.lime};border-radius:999px;">
            <a href="${esc(appUrl)}/relatorio" style="display:inline-block;padding:13px 24px;font:600 15px/20px ${FONT};color:${C.deep};text-decoration:none;">Abrir o relatório na Hynor &rarr;</a>
          </td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:16px 32px 30px;font:400 13px/20px ${FONT};color:${C.muted};">${esc(report.note)}</td></tr>
    </table>
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
      <tr><td style="padding:20px 32px;font:400 12px/18px ${FONT};color:${C.muted};text-align:center;">
        Você recebe este resumo porque autorizou em <a href="${esc(appUrl)}/perfil" style="color:${C.muted};">Perfil &rsaquo; Autorizações</a>. Para parar, é só revogar lá.<br>
        Hynor &middot; finanças pessoais e investimentos, conferidos.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

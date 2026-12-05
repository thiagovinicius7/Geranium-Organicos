// Sobra da Bioloja: tipos e contas usados pelo formulário da loja.
// O formulário (sobras/{id}) é criado a partir do quadro de colheita pelo
// script ferramentas/sobra/sobra.py, que segue as mesmas regras daqui.

export type Destino = "xepa" | "fica";

export interface SobraItem {
  cultura: string;
  unidade: string;      // unidade do app: KG, MÇ, UN, BJ
  rotulo: string;       // como a loja lê: kg, maço, pés, un, bandeja
  destino: Destino;     // folhas e alfaces: xepa; o resto fica para a próxima feira
  anterior: number;     // o que ficou da última sobra conferida
  colhido: number;      // o que chegou nos quadros desta feira
  /** Em colheita no campo, mas fora do quadro: aparece em "Outros produtos", com campos opcionais. */
  extra?: boolean;
}

/**
 * Resposta da loja para um item. Desde dez/2026 a sobra vem separada em
 * xepa e próxima feira; "sobrou" = xepa + fica (as respostas antigas só têm
 * sobrou, e o destino do item diz para onde foi).
 */
export interface SobraResposta {
  sobrou: number;
  perdeu: number;
  xepa?: number;
  fica?: number;
}

/** Xepa, próxima feira e perda de uma resposta (nova ou antiga). */
export function partesResposta(it: Pick<SobraItem, "destino">, r?: Partial<SobraResposta> | null): { xepa: number; fica: number; perdeu: number } {
  if (!r) return { xepa: 0, fica: 0, perdeu: 0 };
  const perdeu = Number(r.perdeu) || 0;
  if (r.xepa !== undefined || r.fica !== undefined) return { xepa: Number(r.xepa) || 0, fica: Number(r.fica) || 0, perdeu };
  const sob = Number(r.sobrou) || 0;
  return it.destino === "xepa" ? { xepa: sob, fica: 0, perdeu } : { xepa: 0, fica: sob, perdeu };
}

/** Dias de feira da Bioloja: terça, quarta, sexta e sábado (getDay). */
export const DIAS_FEIRA = [2, 3, 5, 6];

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function dataLocal(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A feira de um quadro: o próprio dia, se for dia de feira, senão a próxima. */
export function proximaFeira(dataQuadro: string): string {
  const d = dataLocal(dataQuadro);
  while (!DIAS_FEIRA.includes(d.getDay())) d.setDate(d.getDate() + 1);
  return iso(d);
}

/** "terça-feira, 24/11" (sábado fica "sábado, 22/11"). */
export function dataFeiraExtensa(feira: string): string {
  const d = dataLocal(feira);
  const dia = DIAS[d.getDay()];
  const nome = d.getDay() === 0 || d.getDay() === 6 ? dia : `${dia}-feira`;
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Lê números digitados no celular: "3", "2,5" ou "2.5". Qualquer outra coisa é null. */
export function lerNumero(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export function totalNaLoja(it: SobraItem): number {
  return Math.round(((it.anterior || 0) + (it.colhido || 0)) * 1000) / 1000;
}

/** Vendido = o que havia na loja − xepa − próxima feira − perdeu. */
export function vendido(it: SobraItem, r: Partial<SobraResposta>): number {
  const p = partesResposta(it, r);
  return Math.round((totalNaLoja(it) - p.xepa - p.fica - p.perdeu) * 1000) / 1000;
}

/** Grupos da tela, na ordem: folhas, frutas/legumes e os outros produtos em colheita. */
export function agruparItens(itens: SobraItem[]) {
  const xepa: number[] = [], fica: number[] = [], extra: number[] = [];
  itens.forEach((it, i) => (it.extra ? extra : it.destino === "xepa" ? xepa : fica).push(i));
  return [
    { titulo: "Folhas, ervas, alfaces e brócolis", nota: "Normalmente vão para a xepa. Se ainda estiverem bons, anote em Próxima feira.", indices: xepa, extra: false },
    { titulo: "Frutas, legumes e raízes", nota: "Normalmente ficam para a próxima feira.", indices: fica, extra: false },
    { titulo: "Outros produtos em colheita", nota: "Não estavam no quadro. Preencha só se chegou na loja e sobrou ou perdeu.", indices: extra, extra: true },
  ].filter(g => g.indices.length > 0);
}

// ---------------------------------------------------------------- aba Sobras

export type StatusSobra = "aberta" | "enviada" | "conferida";

export interface Sobra {
  id: string;
  feira: string;
  status: StatusSobra;
  itens: SobraItem[];
  sessoes: string[];
  respostas?: SobraResposta[];
  /** Feita pelo previsto do quadro; o "chegou" ainda não é o colhido de verdade. */
  previsto?: boolean;
  quemContou?: string;
  obs?: string;
  enviadoEm?: Date | null;
  conferidoEm?: Date | null;
}

export interface LinhaResumo {
  cultura: string;
  unidade: string;
  rotulo: string;
  destino: Destino;
  anterior: number;
  colhido: number;
  total: number;
  sobrou: number;
  perdeu: number;
  vendido: number;
  fica: number;
  xepa: number;
  extra?: boolean;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Mesma conta do script (sobra.py resumo_de): o que a conferência grava. */
export function resumoSobra(s: Pick<Sobra, "itens" | "respostas">): { linhas: LinhaResumo[]; incoerencias: string[] } {
  const linhas: LinhaResumo[] = [];
  const incoerencias: string[] = [];
  const f = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  // Item que entrou depois de a loja responder (colhido fora do previsto) conta com sobra 0.
  s.itens.forEach((it, i) => {
    if (!s.respostas) return;
    const p = partesResposta(it, s.respostas[i]);
    const total = totalNaLoja(it);
    const xepa = r3(p.xepa), fica = r3(p.fica), per = r3(p.perdeu), sob = r3(xepa + fica);
    // Produto em colheita fora do quadro que não chegou à loja: não entra no resumo.
    if (it.extra && total === 0 && sob + per === 0) return;
    const vend = r3(total - sob - per);
    linhas.push({
      cultura: it.cultura, unidade: it.unidade, rotulo: it.rotulo, destino: it.destino,
      anterior: it.anterior || 0, colhido: it.colhido || 0, total,
      sobrou: sob, perdeu: per, vendido: vend, fica, xepa,
      ...(it.extra ? { extra: true } : {}),
    });
    if (total === 0 && sob + per > 0) incoerencias.push(`${it.cultura}: a loja anotou ${f(sob + per)} ${it.rotulo} de sobra/perda, mas não há colheita lançada para esta feira. Falta lançar a colheita?`);
    else if (vend < 0) incoerencias.push(`${it.cultura}: sobra + perda (${f(r3(sob + per))}) passa do total (${f(total)}).`);
    else if (total > 0 && sob + per === 0 && !it.colhido) incoerencias.push(`${it.cultura}: tinha ${f(total)} da feira anterior e sobrou 0 — vendeu tudo?`);
  });
  return { linhas, incoerencias };
}

/** Sobra cujos quadros foram todos levados para uma sobra de feira posterior (sobra.py ativas). */
export function substitutaDe(s: Sobra, todas: Sobra[]): Sobra | null {
  if (!s.sessoes?.length) return null;
  return todas.find(o => o.id !== s.id && o.feira > s.feira && s.sessoes.every(x => (o.sessoes || []).includes(x))) || null;
}

// ---------------------------------------------------------------- rastreabilidade

export interface DestinoLoja {
  sobraId: string;
  feira: string;
  status: StatusSobra;
  /** Sessões de colheita deste plantio que foram para esta feira. */
  sessoes: string[];
  rotulo: string;
  destino: Destino;
  /** Colhido deste plantio que foi para esta feira. */
  doPlantio: number;
  /** Parte deste plantio na sobra e na perda da cultura naquela feira (null = loja ainda não contou). */
  sobrou: number | null;
  perdeu: number | null;
  /** Divisão da sobra: xepa e próxima feira (null = loja ainda não contou). */
  xepa: number | null;
  fica: number | null;
}

const semAcento = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** Arredonda a parte do plantio: kg com 2 casas, o resto (pés, maços, bandejas) inteiro. */
function arredondaParte(x: number, unidade: string): number {
  return unidade === "KG" ? Math.round(x * 100) / 100 : Math.round(x);
}

/**
 * A sobra de cada feira que recebeu colheitas de um plantio. A loja conta por
 * cultura; quando a feira teve mais de um plantio da cultura, a sobra e a
 * perda são divididas na proporção do que cada um mandou.
 */
export function destinoNaLoja(
  colheitas: { idSessao: string; cultura: string; qtd: number }[],
  sobras: (Sobra & { resumo?: LinhaResumo[] })[]
): DestinoLoja[] {
  const ativas = sobras.filter(s => !substitutaDe(s, sobras));
  const out: DestinoLoja[] = [];
  for (const s of ativas) {
    const minhas = colheitas.filter(h => (s.sessoes || []).includes(h.idSessao));
    if (!minhas.length) continue;
    const cultura = minhas[0].cultura;
    const i = s.itens.findIndex(it => semAcento(it.cultura) === semAcento(cultura));
    if (i < 0) continue;
    const it = s.itens[i];
    const doPlantio = r3(minhas.reduce((a, h) => a + (Number(h.qtd) || 0), 0));
    let xep: number | null = null, fic: number | null = null, per: number | null = null;
    const conferida = s.status === "conferida" ? s.resumo?.find(l => semAcento(l.cultura) === semAcento(cultura)) : undefined;
    if (conferida) { xep = conferida.xepa || 0; fic = conferida.fica || 0; per = conferida.perdeu; }
    else if (s.status !== "aberta" && s.respostas?.[i]) { const p = partesResposta(it, s.respostas[i]); xep = p.xepa; fic = p.fica; per = p.perdeu; }
    const sob = xep === null || fic === null ? null : r3(xep + fic);
    const total = totalNaLoja(it);
    const parte = total > 0 ? Math.min(1, doPlantio / total) : 0;
    out.push({
      sobraId: s.id, feira: s.feira, status: s.status,
      sessoes: Array.from(new Set(minhas.map(h => h.idSessao))),
      rotulo: it.rotulo, destino: conferida?.destino || it.destino, doPlantio,
      sobrou: sob === null ? null : arredondaParte(sob * parte, it.unidade),
      perdeu: per === null ? null : arredondaParte(per * parte, it.unidade),
      xepa: xep === null ? null : arredondaParte(xep * parte, it.unidade),
      fica: fic === null ? null : arredondaParte(fic * parte, it.unidade),
    });
  }
  return out.sort((a, b) => a.feira.localeCompare(b.feira));
}

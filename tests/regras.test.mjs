// Testes das regras do Firestore (perfis Administrador, Editor, Lançamentos).
// Para rodar (precisa de Java):
//   npm i -D firebase-tools @firebase/rules-unit-testing
//   npx firebase emulators:exec --only firestore --project demo-geranium "node tests/regras.test.mjs"

import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { readFileSync } from "fs";
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, addDoc, writeBatch, serverTimestamp, Timestamp, increment } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-geranium",
  firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
});

const hoursAgo = h => Timestamp.fromMillis(Date.now() - h * 3600e3);
await env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore();
  await setDoc(doc(db, "authorized_emails", "lanc_x.com"), { email: "lanc@x.com", role: "lancador" });
  await setDoc(doc(db, "authorized_emails", "ed_x.com"), { email: "ed@x.com", role: "user" });
  await setDoc(doc(db, "authorized_emails", "adm_x.com"), { email: "adm@x.com", role: "admin" });
  await setDoc(doc(db, "metadata", "auth_settings"), { isRestricted: true, allowedDomains: ["@dominio.com"] });
  await setDoc(doc(db, "metadata", "geranium"), { nome: "Sítio" });
  await setDoc(doc(db, "crops", "c1"), { nome: "Alface" });
  await setDoc(doc(db, "licenses", "l1"), { nome: "Selo" });
  await setDoc(doc(db, "plantings", "p1"), { status: "No campo", totalColhido: 0, cultura: "Alface" });
  await setDoc(doc(db, "plantings", "p2"), { status: "No campo", totalColhido: 0, cultura: "Alface" });
  await setDoc(doc(db, "plantings", "pfim"), { status: "Finalizado", totalColhido: 5 });
  await setDoc(doc(db, "plantings", "pperda"), { status: "Finalizado", totalColhido: 0, quantidade: 400, perdas: 0, obs: "" });
  await setDoc(doc(db, "purchases", "k1"), { status: "Ativo", saldo: 10, quantidade: 10 });
  await setDoc(doc(db, "harvests", "hmine"), { qtd: 3, criadoPor: "lanc", criadoEm: hoursAgo(1) });
  await setDoc(doc(db, "harvests", "hold"), { qtd: 3, criadoPor: "lanc", criadoEm: hoursAgo(13) });
  await setDoc(doc(db, "harvests", "hother"), { qtd: 3, criadoPor: "outro", criadoEm: hoursAgo(1) });
  await setDoc(doc(db, "harvests", "hlegacy"), { qtd: 3 });
  const itens = [{ cultura: "Banana Prata", unidade: "KG" }, { cultura: "Couve", unidade: "MÇ" }];
  await setDoc(doc(db, "sobras", "sAberta"), { status: "aberta", feira: "2026-11-24", sessoes: ["COL-1"], itens });
  await setDoc(doc(db, "lojas", "tokLoja"), { sobraId: "sAberta", feira: "2026-11-24", atualizadoEm: hoursAgo(1) });
  await setDoc(doc(db, "sobras", "sAberta2"), { status: "aberta", feira: "2026-11-27", sessoes: ["COL-3"], itens });
  await setDoc(doc(db, "sobras", "sEnviada"), { status: "enviada", feira: "2026-11-21", sessoes: ["COL-0"], itens,
    respostas: [{ sobrou: 1, perdeu: 0 }, { sobrou: 0, perdeu: 0 }], quemContou: "Ana", enviadoEm: hoursAgo(1) });
  await setDoc(doc(db, "sobras", "sPrev"), { status: "enviada", previsto: true, feira: "2026-11-25", sessoes: [], itens,
    respostas: [{ sobrou: 1, perdeu: 0 }, { sobrou: 0, perdeu: 0 }], quemContou: "Ana", enviadoEm: hoursAgo(1) });
  await setDoc(doc(db, "sobras", "sConferida"), { status: "conferida", feira: "2026-11-20", sessoes: [], itens, resumo: [] });
});

const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
const L = as("lanc", "lanc@x.com"), E = as("ed", "ed@x.com"), A = as("adm", "adm@x.com"),
      T = as("thiago", "thiagovinicius7@gmail.com"), D = as("dom", "fulano@dominio.com"),
      S = as("estranho", "estranho@gmail.com"), N = env.unauthenticatedContext().firestore();
const stamp = { criadoPor: "lanc", criadoEm: serverTimestamp() };

let pass = 0, fail = 0;
async function t(name, expectOk, fn) {
  try { await (expectOk ? assertSucceeds : assertFails)(fn()); pass++; console.log("ok   ", name); }
  catch (e) { fail++; console.log("FALHOU", name, "-", e.message.split("\n")[0]); }
}

// Lançador
await t("lanc lê culturas", true, () => getDocs(collection(L, "crops")));
await t("lanc lê colheitas", true, () => getDocs(collection(L, "harvests")));
await t("lanc NÃO altera cultura", false, () => updateDoc(doc(L, "crops", "c1"), { nome: "X" }));
await t("lanc NÃO cria cultura sem assinatura", false, () => addDoc(collection(L, "crops"), { nome: "X" }));
await t("lanc cria cultura nova", true, () => addDoc(collection(L, "crops"), { nome: "Quiabo", dias: 60, duracao: 60, ...stamp }));
await t("lanc NÃO cria cultura sem nome", false, () => addDoc(collection(L, "crops"), { nome: "", ...stamp }));
await t("lanc NÃO apaga cultura", false, () => deleteDoc(doc(L, "crops", "c1")));
await t("lanc NÃO altera licença", false, () => updateDoc(doc(L, "licenses", "l1"), { nome: "X" }));
await t("lanc NÃO altera config", false, () => setDoc(doc(L, "metadata", "geranium"), { nome: "X" }));
await t("lanc NÃO libera e-mails", false, () => setDoc(doc(L, "authorized_emails", "z"), { email: "z@z", role: "admin" }));
await t("lanc NÃO se promove", false, () => updateDoc(doc(L, "authorized_emails", "lanc_x.com"), { role: "admin" }));
await t("lanc cria colheita", true, () => addDoc(collection(L, "harvests"), { qtd: 2, ...stamp }));
await t("lanc NÃO cria colheita sem assinatura", false, () => addDoc(collection(L, "harvests"), { qtd: 2 }));
await t("lanc NÃO cria colheita em nome de outro", false, () => addDoc(collection(L, "harvests"), { qtd: 2, criadoPor: "outro", criadoEm: serverTimestamp() }));
await t("lanc NÃO cria colheita com qtd 0", false, () => addDoc(collection(L, "harvests"), { qtd: 0, ...stamp }));
await t("lanc corrige qtd da própria colheita recente", true, () => updateDoc(doc(L, "harvests", "hmine"), { qtd: 4 }));
await t("lanc NÃO muda outro campo da colheita", false, () => updateDoc(doc(L, "harvests", "hmine"), { cultura: "X" }));
await t("lanc NÃO corrige colheita de 13h atrás", false, () => updateDoc(doc(L, "harvests", "hold"), { qtd: 4 }));
await t("lanc NÃO corrige colheita de outro", false, () => updateDoc(doc(L, "harvests", "hother"), { qtd: 4 }));
await t("lanc NÃO corrige colheita antiga sem assinatura", false, () => updateDoc(doc(L, "harvests", "hlegacy"), { qtd: 4 }));
await t("lanc NÃO apaga colheita de outro", false, () => deleteDoc(doc(L, "harvests", "hother")));
await t("lanc NÃO apaga colheita antiga", false, () => deleteDoc(doc(L, "harvests", "hold")));
await t("lanc cria plantio", true, () => addDoc(collection(L, "plantings"), { status: "No campo", totalColhido: 0, ...stamp }));
await t("lanc NÃO cria plantio já finalizado", false, () => addDoc(collection(L, "plantings"), { status: "Finalizado", totalColhido: 0, ...stamp }));
await t("lanc inicia colheita do plantio", true, () => updateDoc(doc(L, "plantings", "p1"), { status: "Colhendo" }));
await t("lanc atualiza total colhido", true, () => updateDoc(doc(L, "plantings", "p1"), { totalColhido: 7, status: "Colhendo" }));
await t("lanc NÃO finaliza plantio sem data de fim", false, () => updateDoc(doc(L, "plantings", "p1"), { status: "Finalizado" }));
await t("lanc NÃO finaliza mexendo em outro campo", false, () => updateDoc(doc(L, "plantings", "p1"), { status: "Finalizado", dataFim: "2026-10-21", totalColhido: 0 }));
await t("lanc NÃO reescreve fim de plantio já finalizado", false, () => updateDoc(doc(L, "plantings", "pfim"), { status: "Finalizado", dataFim: "2026-10-21" }));
await t("lanc registra perda em plantio encerrado", true, () => updateDoc(doc(L, "plantings", "pperda"), { perdas: 400, obs: "Perda total pela chuva." }));
await t("lanc NÃO registra perda maior que o plantado", false, () => updateDoc(doc(L, "plantings", "pperda"), { perdas: 401 }));
await t("lanc NÃO registra perda negativa", false, () => updateDoc(doc(L, "plantings", "pperda"), { perdas: -1 }));
await t("lanc NÃO registra perda em texto", false, () => updateDoc(doc(L, "plantings", "pperda"), { perdas: "400" }));
await t("lanc NÃO muda só a observação", false, () => updateDoc(doc(L, "plantings", "pperda"), { obs: "X" }));
await t("lanc NÃO muda outro campo junto da perda", false, () => updateDoc(doc(L, "plantings", "pperda"), { perdas: 10, totalColhido: 9 }));
await t("lanc NÃO edita outros campos do plantio", false, () => updateDoc(doc(L, "plantings", "p1"), { cultura: "X" }));
await t("lanc NÃO reabre plantio finalizado", false, () => updateDoc(doc(L, "plantings", "pfim"), { status: "Colhendo" }));
await t("lanc NÃO apaga plantio", false, () => deleteDoc(doc(L, "plantings", "p1")));
await t("lanc cria compra", true, () => setDoc(doc(L, "purchases", "k2"), { status: "Ativo", saldo: 5, quantidade: 5, ...stamp }));
await t("lanc NÃO cria compra com saldo inflado", false, () => setDoc(doc(L, "purchases", "k3"), { status: "Ativo", saldo: 50, quantidade: 5, ...stamp }));
await t("lanc baixa estoque", true, () => updateDoc(doc(L, "purchases", "k1"), { saldo: 8, status: "Ativo" }));
await t("lanc NÃO aumenta estoque", false, () => updateDoc(doc(L, "purchases", "k1"), { saldo: 50 }));
await t("lanc NÃO edita fornecedor", false, () => updateDoc(doc(L, "purchases", "k1"), { fornecedor: "X" }));
await t("lanc NÃO apaga compra", false, () => deleteDoc(doc(L, "purchases", "k1")));
await t("lanc grava colheita + total do plantio juntos", true, () => {
  const b = writeBatch(L);
  b.set(doc(collection(L, "harvests")), { qtd: 1, ...stamp });
  b.update(doc(L, "plantings", "p1"), { totalColhido: 8, status: "Colhendo" });
  return b.commit();
});
await t("lanc cria perene já em colheita", true, () => addDoc(collection(L, "plantings"), { tipo: "Perene", status: "Colhendo", totalColhido: 0, ...stamp }));
await t("lanc NÃO cria muda já em colheita", false, () => addDoc(collection(L, "plantings"), { tipo: "Muda", status: "Colhendo", totalColhido: 0, ...stamp }));
await t("lanc grava colheita com total somado no servidor (increment)", true, () => {
  const b = writeBatch(L);
  b.set(doc(collection(L, "harvests")), { qtd: 2, unidade: "kg", idLote: "k1", ...stamp });
  b.update(doc(L, "plantings", "p1"), { totalColhido: increment(2), status: "Colhendo" });
  return b.commit();
});
await t("lanc corrige a própria colheita e o total junto", true, () => {
  const b = writeBatch(L);
  b.update(doc(L, "harvests", "hmine"), { qtd: 5 });
  b.update(doc(L, "plantings", "p1"), { totalColhido: increment(1) });
  return b.commit();
});
await t("lanc NÃO deixa o total colhido negativo", false, () => updateDoc(doc(L, "plantings", "p1"), { totalColhido: increment(-1000) }));
await t("lanc apaga a própria colheita recente", true, () => deleteDoc(doc(L, "harvests", "hmine")));
await t("lanc faz Mudar ID (encerra um, inicia outro)", true, () => {
  const b = writeBatch(L);
  b.update(doc(L, "plantings", "p1"), { status: "Finalizado", dataFim: "2026-10-21", obs: "Colheita encerrada em 21/10/2026." });
  b.update(doc(L, "plantings", "p2"), { status: "Colhendo" });
  return b.commit();
});

// Editor
await t("editor altera cultura", true, () => updateDoc(doc(E, "crops", "c1"), { nome: "Alface Crespa" }));
await t("editor finaliza plantio", true, () => updateDoc(doc(E, "plantings", "p1"), { status: "Finalizado" }));
await t("editor apaga colheita de outro", true, () => deleteDoc(doc(E, "harvests", "hother")));
await t("editor altera config", true, () => setDoc(doc(E, "metadata", "geranium"), { nome: "Sítio Geranium" }));
await t("editor NÃO libera e-mails", false, () => setDoc(doc(E, "authorized_emails", "z"), { email: "z@z" }));
await t("editor NÃO muda modo de acesso", false, () => setDoc(doc(E, "metadata", "auth_settings"), { isRestricted: false }));
await t("domínio liberado edita", true, () => updateDoc(doc(D, "crops", "c1"), { nome: "Y" }));

// Admin
await t("admin cadastrado libera e-mails", true, () => setDoc(doc(A, "authorized_emails", "novo_x.com"), { email: "novo@x.com", role: "lancador" }));
await t("admin permanente muda modo de acesso", true, () => setDoc(doc(T, "metadata", "auth_settings"), { isRestricted: true, allowedDomains: ["@dominio.com"] }));

// Sem acesso
await t("estranho NÃO lê culturas", false, () => getDocs(collection(S, "crops")));
await t("estranho lê só o próprio cadastro (inexistente)", true, () => getDoc(doc(S, "authorized_emails", "estranho_gmail.com")));
await t("estranho NÃO lê cadastro de outro", false, () => getDoc(doc(S, "authorized_emails", "lanc_x.com")));
await t("sem login NÃO lê nada", false, () => getDocs(collection(N, "harvests")));

// Sobra da loja (link sem login)
const resp = { respostas: [{ sobrou: 20, perdeu: 2 }, { sobrou: 3, perdeu: 0 }], quemContou: "Maria", obs: "", enviadoEm: serverTimestamp(), status: "enviada" };
const novaSobra = { status: "aberta", feira: "2026-11-25", sessoes: ["COL-2"], itens: [{ cultura: "Couve", unidade: "MÇ" }], ...stamp };
await t("loja (sem login) abre o formulário pelo link", true, () => getDoc(doc(N, "sobras", "sAberta")));
await t("loja NÃO lista os formulários", false, () => getDocs(collection(N, "sobras")));
await t("loja envia a sobra", true, () => updateDoc(doc(N, "sobras", "sAberta"), resp));
await t("loja corrige antes da conferência", true, () => updateDoc(doc(N, "sobras", "sEnviada"), resp));
await t("loja NÃO responde formulário conferido", false, () => updateDoc(doc(N, "sobras", "sConferida"), resp));
await t("loja NÃO muda a lista de itens", false, () => updateDoc(doc(N, "sobras", "sEnviada"), { ...resp, itens: [] }));
await t("loja NÃO manda respostas a menos", false, () => updateDoc(doc(N, "sobras", "sEnviada"), { ...resp, respostas: [{ sobrou: 1, perdeu: 0 }] }));
await t("loja NÃO envia sem dizer quem contou", false, () => updateDoc(doc(N, "sobras", "sEnviada"), { ...resp, quemContou: "" }));
await t("loja NÃO marca como conferida", false, () => updateDoc(doc(N, "sobras", "sEnviada"), { ...resp, status: "conferida" }));
await t("loja NÃO cria formulário", false, () => addDoc(collection(N, "sobras"), { ...novaSobra, criadoPor: null }));
await t("loja NÃO apaga formulário", false, () => deleteDoc(doc(N, "sobras", "sAberta")));
await t("lanc lista os formulários", true, () => getDocs(collection(L, "sobras")));
await t("lanc cria formulário de sobra", true, () => addDoc(collection(L, "sobras"), novaSobra));
await t("lanc NÃO cria formulário já respondido", false, () => addDoc(collection(L, "sobras"), { ...novaSobra, respostas: [] }));
await t("lanc NÃO cria formulário sem itens", false, () => addDoc(collection(L, "sobras"), { ...novaSobra, itens: [] }));
await t("lanc acrescenta outro quadro à lista aberta", true, () => updateDoc(doc(L, "sobras", "sAberta2"), { itens: [...[{ cultura: "Banana Prata", unidade: "KG" }, { cultura: "Couve", unidade: "MÇ" }], { cultura: "Inhame", unidade: "KG" }], sessoes: ["COL-3", "COL-4"] }));
await t("lanc NÃO aumenta lista já respondida", false, () => updateDoc(doc(L, "sobras", "sEnviada"), { itens: [{ cultura: "X" }], sessoes: ["A"] }));
const itens3 = [{ cultura: "Banana Prata", unidade: "KG" }, { cultura: "Couve", unidade: "MÇ" }, { cultura: "Inhame", unidade: "KG" }];
await t("lanc NÃO confere sobra que ainda está no previsto", false, () => updateDoc(doc(L, "sobras", "sPrev"), { status: "conferida", resumo: [], conferidoPor: "lanc", conferidoEm: serverTimestamp() }));
await t("lanc NÃO troca o previsto por menos itens", false, () => updateDoc(doc(L, "sobras", "sPrev"), { itens: [{ cultura: "Couve", unidade: "MÇ" }], sessoes: ["COL-9"], previsto: false, realizadoEm: serverTimestamp() }));
await t("lanc NÃO mexe nas respostas ao realizar", false, () => updateDoc(doc(L, "sobras", "sPrev"), { itens: itens3, sessoes: ["COL-9"], previsto: false, realizadoEm: serverTimestamp(), respostas: [] }));
await t("lanc NÃO realiza sobra que não é de previsto", false, () => updateDoc(doc(L, "sobras", "sEnviada"), { itens: itens3, sessoes: ["COL-9"], previsto: false, realizadoEm: serverTimestamp() }));
await t("lanc troca o previsto pelo realizado depois de a loja enviar", true, () => updateDoc(doc(L, "sobras", "sPrev"), { itens: itens3, sessoes: ["COL-9"], previsto: false, realizadoEm: serverTimestamp() }));
await t("lanc NÃO realiza de novo", false, () => updateDoc(doc(L, "sobras", "sPrev"), { itens: itens3, sessoes: ["COL-9", "COL-10"], previsto: false, realizadoEm: serverTimestamp() }));
await t("lanc confere a sobra enviada", true, () => updateDoc(doc(L, "sobras", "sEnviada"), { status: "conferida", resumo: [{ cultura: "Couve" }], conferidoPor: "lanc", conferidoEm: serverTimestamp() }));
await t("lanc NÃO confere em nome de outro", false, () => updateDoc(doc(L, "sobras", "sAberta"), { status: "conferida", resumo: [], conferidoPor: "outro", conferidoEm: serverTimestamp() }));
await t("lanc NÃO apaga formulário", false, () => deleteDoc(doc(L, "sobras", "sConferida")));
await t("loja abre o link fixo", true, () => getDoc(doc(N, "lojas", "tokLoja")));
await t("loja NÃO lista links fixos", false, () => getDocs(collection(N, "lojas")));
await t("loja NÃO muda o link fixo", false, () => updateDoc(doc(N, "lojas", "tokLoja"), { sobraId: "sConferida" }));
await t("lanc aponta o link fixo para a sobra nova", true, () => setDoc(doc(L, "lojas", "tokLoja"), { sobraId: "sAberta2", feira: "2026-11-27", atualizadoEm: serverTimestamp() }));
await t("lanc cria o link fixo", true, () => setDoc(doc(L, "lojas", "tokNovo"), { sobraId: "sAberta2", feira: "2026-11-27", atualizadoEm: serverTimestamp() }));
await t("lanc NÃO aponta para sobra inexistente", false, () => setDoc(doc(L, "lojas", "tokLoja"), { sobraId: "naoExiste", feira: "2026-11-27", atualizadoEm: serverTimestamp() }));
await t("lanc NÃO põe outros campos no link fixo", false, () => setDoc(doc(L, "lojas", "tokLoja"), { sobraId: "sAberta2", feira: "2026-11-27", atualizadoEm: serverTimestamp(), x: 1 }));
await t("lanc NÃO apaga o link fixo", false, () => deleteDoc(doc(L, "lojas", "tokLoja")));
await t("estranho logado NÃO lista os formulários", false, () => getDocs(collection(S, "sobras")));

console.log(`\n${pass} ok, ${fail} falhas`);
await env.cleanup();
process.exit(fail ? 1 : 0);

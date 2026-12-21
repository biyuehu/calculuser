import { type Ty, parseTy } from "../types/ty";
import type { DraftTerm } from "./draft";
import type { VarName } from "./names";
import { type Term, atom } from "./term";

interface ParseState {
	readonly source: string;
	cursor: number;
}

interface AstBuilder<T> {
	readonly hole: (() => T) | null;
	readonly varNode: (index: number, name: VarName) => T;
	readonly atomNode: (name: string) => T;
	readonly gadNode: (id: string) => T;
	readonly lamNode: (param: VarName, ty: Ty | undefined, body: T) => T;
	readonly appNode: (fn: T, arg: T) => T;
	readonly annNode: (term: T, ty: Ty) => T;
}

const TERM_BUILDER: AstBuilder<Term> = {
	hole: null,
	varNode: (index) => ({ kind: "var", index }),
	atomNode: (name) => atom(name),
	gadNode: (id) => ({ kind: "gad", id }),
	lamNode: (_param, ty, body) => ({ kind: "lam", ty, body }),
	appNode: (fn, arg) => ({ kind: "app", fn, arg }),
	annNode: (term, ty) => ({ kind: "ann", term, ty }),
};

const DRAFT_BUILDER: AstBuilder<DraftTerm> = {
	hole: () => ({ kind: "hole" }),
	varNode: (_index, name) => ({ kind: "var", name }),
	atomNode: (name) => ({ kind: "atom", name }),
	gadNode: (id) => ({ kind: "gad", id }),
	lamNode: (param, ty, body) => ({ kind: "lam", param, ty, body }),
	appNode: (fn, arg) => ({ kind: "app", fn, arg }),
	annNode: (term) => term,
};

function skipWhitespace(state: ParseState): void {
	while (state.cursor < state.source.length && /\s/.test(state.source[state.cursor])) state.cursor += 1;
}

function readIdentifier(state: ParseState): VarName {
	const start = state.cursor;
	while (state.cursor < state.source.length && /[A-Za-z0-9_]/.test(state.source[state.cursor])) state.cursor += 1;
	return state.source.slice(start, state.cursor) as VarName;
}

function parseTypeFragment(state: ParseState, delimiter: "." | ")"): Ty {
	skipWhitespace(state);
	const start = state.cursor;
	let depth = 0;
	while (state.cursor < state.source.length) {
		const char = state.source[state.cursor];
		if (char === "(") depth += 1;
		else if (char === ")") {
			if (depth === 0 && delimiter === ")") break;
			depth -= 1;
		} else if (char === "." && depth === 0 && delimiter === ".") {
			break;
		}
		state.cursor += 1;
	}
	const raw = state.source.slice(start, state.cursor).trim();
	if (raw.length === 0) throw new Error(`Expected type expression at position ${start}`);
	return parseTy(raw);
}

function parseAtomOrVar<T>(state: ParseState, env: readonly string[], builder: AstBuilder<T>): T | null {
	skipWhitespace(state);
	if (state.cursor >= state.source.length) return null;
	const character = state.source[state.cursor];
	if (character === ")" || character === "." || character === ":") return null;
	if (character === "(") {
		state.cursor += 1;
		const inner = parseExpr(state, env, builder);
		skipWhitespace(state);
		if (state.source[state.cursor] === ":") {
			state.cursor += 1;
			const ty = parseTypeFragment(state, ")");
			skipWhitespace(state);
			if (state.source[state.cursor] !== ")") throw new Error("Expected closing parenthesis");
			state.cursor += 1;
			return builder.annNode(inner, ty);
		}
		if (state.source[state.cursor] !== ")") throw new Error("Expected closing parenthesis");
		state.cursor += 1;
		return inner;
	}
	if (character === "λ") return parseExpr(state, env, builder);
	if (character === "?" && builder.hole !== null) {
		state.cursor += 1;
		return builder.hole();
	}
	if (character === "@") {
		state.cursor += 1;
		return builder.gadNode(readIdentifier(state));
	}
	const identifier = readIdentifier(state);
	if (identifier.length === 0) throw new Error(`Unexpected token at position ${state.cursor}`);
	if (/^[A-Z]/.test(identifier)) return builder.atomNode(identifier);
	const boundPosition = env.lastIndexOf(identifier);
	if (boundPosition < 0) throw new Error(`Unbound variable: ${identifier}`);
	return builder.varNode(env.length - 1 - boundPosition, identifier);
}

function parseExpr<T>(state: ParseState, env: readonly string[], builder: AstBuilder<T>): T {
	skipWhitespace(state);
	const character = state.source[state.cursor];
	if (character === "λ") {
		state.cursor += 1;
		skipWhitespace(state);
		let param: VarName;
		let paramTy: Ty | undefined;
		if (state.source[state.cursor] === "(") {
			state.cursor += 1;
			skipWhitespace(state);
			param = readIdentifier(state);
			skipWhitespace(state);
			if (state.source[state.cursor] === ":") {
				state.cursor += 1;
				paramTy = parseTypeFragment(state, ")");
			}
			skipWhitespace(state);
			if (state.source[state.cursor] !== ")") throw new Error("Expected ')' after parameter declaration");
			state.cursor += 1;
		} else {
			param = readIdentifier(state);
			skipWhitespace(state);
			if (state.source[state.cursor] === ":") {
				state.cursor += 1;
				paramTy = parseTypeFragment(state, ".");
			}
		}
		skipWhitespace(state);
		if (state.source[state.cursor] !== ".") throw new Error("Expected '.' after lambda parameter");
		state.cursor += 1;
		return builder.lamNode(param, paramTy, parseExpr(state, [...env, param], builder));
	}
	let current = parseAtomOrVar(state, env, builder);
	if (current === null) throw new Error(`Expected expression at position ${state.cursor}`);
	while (true) {
		const next = parseAtomOrVar(state, env, builder);
		if (next === null) return current;
		current = builder.appNode(current, next);
	}
}

function parseWithBuilder<T>(source: string, env: readonly string[], builder: AstBuilder<T>): T {
	const state: ParseState = { source, cursor: 0 };
	const parsed = parseExpr(state, env, builder);
	skipWhitespace(state);
	if (state.cursor < state.source.length) throw new Error(`Trailing characters at position ${state.cursor}`);
	return parsed;
}

export function parseLambda(source: string): Term {
	return parseWithBuilder(source, [], TERM_BUILDER);
}

export function parseDraft(source: string, env: readonly VarName[]): DraftTerm {
	return parseWithBuilder(source, env, DRAFT_BUILDER);
}

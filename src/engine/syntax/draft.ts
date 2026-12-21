import { type Ty, any } from "../types/ty";
import { type VarName, varNameAtDepth } from "./names";
import { type GadgetId, type Path, type Term, atom } from "./term";

export type DraftTerm =
	| { readonly kind: "hole" }
	| { readonly kind: "var"; readonly name: VarName }
	| { readonly kind: "atom"; readonly name: string }
	| { readonly kind: "gad"; readonly id: GadgetId }
	| { readonly kind: "lam"; readonly param: VarName; readonly ty?: Ty; readonly body: DraftTerm }
	| { readonly kind: "app"; readonly fn: DraftTerm; readonly arg: DraftTerm };

export function findFirstHole(draft: DraftTerm, path: Path): Path | null {
	if (draft.kind === "hole") return path;
	if (draft.kind === "lam") return findFirstHole(draft.body, `${path}b`);
	if (draft.kind === "app") return findFirstHole(draft.fn, `${path}f`) ?? findFirstHole(draft.arg, `${path}a`);
	return null;
}

export function findAllHoles(draft: DraftTerm, path: Path): readonly Path[] {
	if (draft.kind === "hole") return [path];
	if (draft.kind === "lam") return findAllHoles(draft.body, `${path}b`);
	if (draft.kind === "app") return [...findAllHoles(draft.fn, `${path}f`), ...findAllHoles(draft.arg, `${path}a`)];
	return [];
}

export function findAllNodes(draft: DraftTerm, path: Path): readonly Path[] {
	if (draft.kind === "lam") return [path, ...findAllNodes(draft.body, `${path}b`)];
	if (draft.kind === "app")
		return [path, ...findAllNodes(draft.fn, `${path}f`), ...findAllNodes(draft.arg, `${path}a`)];
	return [path];
}

export function getDraftAtPath(draft: DraftTerm, path: Path): DraftTerm | null {
	if (path.length === 0) return draft;
	const segment = path[0];
	const remaining = path.slice(1);
	if (draft.kind === "lam" && segment === "b") return getDraftAtPath(draft.body, remaining);
	if (draft.kind === "app")
		return segment === "f" ? getDraftAtPath(draft.fn, remaining) : getDraftAtPath(draft.arg, remaining);
	return null;
}

export function setDraftAtPath(draft: DraftTerm, path: Path, replacement: DraftTerm): DraftTerm {
	if (path.length === 0) return replacement;
	const segment = path[0];
	const remaining = path.slice(1);
	if (draft.kind === "lam" && segment === "b")
		return {
			kind: "lam",
			param: draft.param,
			ty: draft.ty,
			body: setDraftAtPath(draft.body, remaining, replacement),
		};
	if (draft.kind === "app")
		return segment === "f"
			? { kind: "app", fn: setDraftAtPath(draft.fn, remaining, replacement), arg: draft.arg }
			: { kind: "app", fn: draft.fn, arg: setDraftAtPath(draft.arg, remaining, replacement) };
	return draft;
}

export function getScopeAt(draft: DraftTerm, path: Path): readonly VarName[] {
	const scope: VarName[] = [];
	let current = draft;
	for (const character of path)
		if (character === "b" && current.kind === "lam") {
			scope.push(current.param);
			current = current.body;
		} else {
			current =
				character === "f" && current.kind === "app"
					? current.fn
					: character === "a" && current.kind === "app"
						? current.arg
						: current;
		}
	return scope;
}

export function countDraftSize(draft: DraftTerm): number {
	switch (draft.kind) {
		case "hole":
			return 0;
		case "lam":
			return 1 + countDraftSize(draft.body);
		case "app":
			return 1 + countDraftSize(draft.fn) + countDraftSize(draft.arg);
		case "var":
		case "atom":
		case "gad":
			return 1;
	}
}

export function draftToTerm(draft: DraftTerm, env: readonly string[]): Term {
	switch (draft.kind) {
		case "hole":
			throw new Error("Draft contains unfilled hole");
		case "atom":
			return atom(draft.name);
		case "gad":
			return { kind: "gad", id: draft.id };
		case "var": {
			const foundPosition = env.lastIndexOf(draft.name);
			if (foundPosition < 0) throw new Error(`Unbound variable: ${draft.name}`);
			return { kind: "var", index: env.length - 1 - foundPosition };
		}
		case "lam":
			return {
				kind: "lam",
				ty: draft.ty,
				body: draftToTerm(draft.body, [...env, draft.param]),
			};
		case "app":
			return { kind: "app", fn: draftToTerm(draft.fn, env), arg: draftToTerm(draft.arg, env) };
	}
}

export function draftToInferTerm(draft: DraftTerm, env: readonly string[]): Term {
	switch (draft.kind) {
		case "hole":
			return { kind: "atom", name: "?", ty: any };
		case "atom":
			return atom(draft.name);
		case "gad":
			return { kind: "gad", id: draft.id };
		case "var": {
			const foundPosition = env.lastIndexOf(draft.name);
			return { kind: "var", index: foundPosition < 0 ? 0 : env.length - 1 - foundPosition };
		}
		case "lam":
			return {
				kind: "lam",
				ty: draft.ty,
				body: draftToInferTerm(draft.body, [...env, draft.param]),
			};
		case "app":
			return {
				kind: "app",
				fn: draftToInferTerm(draft.fn, env),
				arg: draftToInferTerm(draft.arg, env),
			};
	}
}

export function termToDraft(term: Term): DraftTerm {
	const convert = (t: Term, depth: number): DraftTerm => {
		switch (t.kind) {
			case "atom":
				return { kind: "atom", name: t.name };
			case "gad":
				return { kind: "gad", id: t.id };
			case "var":
				return { kind: "var", name: varNameAtDepth(depth - 1 - t.index) };
			case "lam":
				return { kind: "lam", param: varNameAtDepth(depth), ty: t.ty, body: convert(t.body, depth + 1) };
			case "app":
				return { kind: "app", fn: convert(t.fn, depth), arg: convert(t.arg, depth) };
			case "ann":
				return convert(t.term, depth);
		}
	};
	return convert(term, 0);
}

export function findDraftViolation(
	draft: DraftTerm,
	knownIds: ReadonlySet<string>,
	allowedIds: readonly string[],
	allowLam: boolean,
): string | null {
	switch (draft.kind) {
		case "hole":
		case "var":
		case "atom":
			return null;
		case "gad":
			if (!knownIds.has(draft.id)) return `未知零件 @${draft.id}`;
			return allowedIds.includes(draft.id) ? null : `当前委托不可使用零件 @${draft.id}`;
		case "lam":
			return !allowLam ? "当前委托禁止自行开槽 (λ)" : findDraftViolation(draft.body, knownIds, allowedIds, allowLam);
		case "app":
			return (
				findDraftViolation(draft.fn, knownIds, allowedIds, allowLam) ??
				findDraftViolation(draft.arg, knownIds, allowedIds, allowLam)
			);
	}
}

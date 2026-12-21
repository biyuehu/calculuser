import type { Registry } from "../semantics/gadget";
import { formatTy } from "../types/ty";
import type { DraftTerm } from "./draft";
import { varNameAtDepth } from "./names";
import type { Term } from "./term";

function formatTerm(term: Term, registry: Registry | null, depth: number): string {
	switch (term.kind) {
		case "var":
			return varNameAtDepth(depth - 1 - term.index);
		case "atom":
			return term.name;
		case "gad": {
			if (registry === null || term.id === "I" || term.id === "K" || term.id === "S") return term.id;
			const entry = registry.get(term.id);
			return entry !== void 0 ? `(${formatTerm(entry.def, registry, depth)})` : term.id;
		}
		case "ann":
			return registry === null
				? `(${formatTerm(term.term, null, depth)} : ${formatTy(term.ty)})`
				: formatTerm(term.term, registry, depth);
		case "lam": {
			const param = varNameAtDepth(depth);
			const bodyStr = formatTerm(term.body, registry, depth + 1);
			return term.ty !== void 0 ? `λ(${param}: ${formatTy(term.ty)}).${bodyStr}` : `λ${param}.${bodyStr}`;
		}
		case "app": {
			const fnStr =
				term.fn.kind === "lam" ? `(${formatTerm(term.fn, registry, depth)})` : formatTerm(term.fn, registry, depth);
			const argStr =
				term.arg.kind === "app" || term.arg.kind === "lam"
					? `(${formatTerm(term.arg, registry, depth)})`
					: formatTerm(term.arg, registry, depth);
			return `${fnStr} ${argStr}`;
		}
	}
}

export function printTerm(term: Term): string {
	return formatTerm(term, null, 0);
}

export function printXRayTerm(term: Term, registry: Registry): string {
	return formatTerm(term, registry, 0);
}

export function printDraft(draft: DraftTerm): string {
	switch (draft.kind) {
		case "hole":
			return "?";
		case "var":
		case "atom":
			return draft.name;
		case "gad":
			return `@${draft.id}`;
		case "lam":
			return draft.ty !== void 0
				? `λ(${draft.param}: ${formatTy(draft.ty)}).${printDraft(draft.body)}`
				: `λ${draft.param}.${printDraft(draft.body)}`;
		case "app": {
			const fnStr = draft.fn.kind === "lam" ? `(${printDraft(draft.fn)})` : printDraft(draft.fn);
			const argStr =
				draft.arg.kind === "app" || draft.arg.kind === "lam" ? `(${printDraft(draft.arg)})` : printDraft(draft.arg);
			return `${fnStr} ${argStr}`;
		}
	}
}

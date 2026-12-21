import { onCleanup, onMount } from "solid-js";

export type KeyScopeLevel = "modal" | "view" | "global";

export interface KeyBinding {
	readonly key?: string | readonly string[];
	readonly ctrl?: boolean;
	readonly shift?: boolean;
	readonly alt?: boolean;
	readonly inInput?: boolean;
	readonly predicate?: (event: KeyboardEvent) => boolean;
	// biome-ignore lint/suspicious/noConfusingVoidType: handle can return boolean to control propagation or void
	readonly handle: (event: KeyboardEvent) => boolean | void;
}

export interface KeyScope {
	readonly id: string;
	readonly level: KeyScopeLevel;
	readonly active?: () => boolean;
	readonly bindings: readonly KeyBinding[];
}

export type ShortcutGroupId = "assembly" | "playback" | "viewport" | "dialogue";

export interface ShortcutEntry {
	readonly key?: string | readonly string[];
	readonly ctrl?: boolean;
	readonly shift?: boolean;
	readonly alt?: boolean;
	readonly inInput?: boolean;
	readonly group?: ShortcutGroupId;
	readonly label?: string;
	readonly badge?: string;
}

export const SHORTCUT_GROUPS: readonly { readonly id: ShortcutGroupId; readonly title: string }[] = [
	{ id: "assembly", title: "装配与零件填入" },
	{ id: "playback", title: "运转、试机与关卡" },
	{ id: "viewport", title: "视口与界面辅助" },
	{ id: "dialogue", title: "剧情对话与接待台" },
];

export const SHORTCUTS = {
	fillLam: { key: "q", ctrl: false, alt: false, group: "assembly", label: "开槽（抽象机）", badge: "[Q]" },
	fillApp: { key: "e", ctrl: false, alt: false, group: "assembly", label: "喂入（应用连接器）", badge: "[E]" },
	fillI: { key: "i", ctrl: false, alt: false },
	fillS: { key: "s", ctrl: false, alt: false },
	fillK: { key: "k", ctrl: false, alt: false },
	fillTools: { group: "assembly", label: "填入对应工具", badge: "[I] [S] [K]" },
	fillVar: { group: "assembly", label: "填入作用域信号珠（0 为当前最内层）", badge: "[0] ~ [9]" },
	cyclePrev: { key: "a", ctrl: false, alt: false },
	cycleNext: { key: "d", ctrl: false, alt: false },
	cycleNode: { group: "assembly", label: "左右循环切换选中的项", badge: "[A] [D]" },
	selectNode: { group: "assembly", label: "选中空槽或任意模块", badge: "左键点击" },
	copyDraft: {
		key: "c",
		ctrl: true,
		alt: false,
		group: "assembly",
		label: "复制选中模块 / 整式",
		badge: "[Ctrl] + [C]",
	},
	pasteDraft: {
		key: "v",
		ctrl: true,
		alt: false,
		group: "assembly",
		label: "粘贴并填入 / 替换选中位置",
		badge: "[Ctrl] + [V]",
	},
	openExpression: { key: "/", group: "assembly", label: "打开 λ 表达式编辑", badge: "[/]" },
	dismantle: {
		key: ["Delete", "Backspace"],
		group: "assembly",
		label: "拆解零件",
		badge: "[Del] / [Backspace] 或右键",
	},
	undo: { key: "z", group: "viewport", label: "撤销上一步操作", badge: "[Z] 或 [Ctrl] + [Z]" },
	playStep: { key: " ", group: "playback", label: "单步开动 / 单步归约", badge: "[Space]" },
	fastForward: { key: " ", shift: true, group: "playback", label: "快进到底", badge: "[Shift] + [Space]" },
	stepBack: { key: "ArrowLeft" },
	stepForward: { key: "ArrowRight" },
	tapeStep: { group: "playback", label: "纸带时间轴步退 / 步进", badge: "[←] [→]" },
	resetBench: { key: "r", ctrl: false, alt: false, group: "playback", label: "重置残局纸带", badge: "[R]" },
	deliverOrNext: { key: "Enter", group: "playback", label: "验货交付 / 通关下一关", badge: "[Enter]" },
	modalSubmit: { key: "Enter", ctrl: true, inInput: true },
	centerCanvas: { key: "f", ctrl: false, alt: false, group: "viewport", label: "集中画布", badge: "[F]" },
	fullscreen: { group: "viewport", label: "切换全屏显示", badge: "[F11]" },
	zoomIn: { key: ["+", "="] },
	zoomOut: { key: ["-", "_"] },
	zoomCanvas: { group: "viewport", label: "画布缩放", badge: "[+] [-] 或滚轮" },
	panCanvas: { group: "viewport", label: "平移视口", badge: "左键拖拽空白画布" },
	toggleXRay: { key: "x", ctrl: false, alt: false, group: "viewport", label: "透视模式", badge: "[X]" },
	toggleHint: { key: "h", ctrl: false, alt: false, group: "viewport", label: "显示 / 收起提示", badge: "[H]" },
	toggleWorkshop: { key: "m", ctrl: false, alt: false, group: "viewport", label: "工坊总览地图开关", badge: "[M]" },
	toggleSettings: { key: "o", ctrl: false, alt: false, group: "viewport", label: "设置面板与指南开关", badge: "[O]" },
	escapeClose: { key: "Escape", inInput: true, group: "viewport", label: "关闭弹窗 / 返回主界面", badge: "[Esc]" },
	modalTab: { key: "Tab", group: "viewport", label: "弹窗内切换标签页", badge: "[Tab]" },
	dialogueAdvance: {
		key: [" ", "Enter"],
		group: "dialogue",
		label: "推进对话 / 立即显现文本",
		badge: "[Space] / [Enter]",
	},
	dialogueChoice: { group: "dialogue", label: "选择对应数字分支选项", badge: "[1] ~ [9]" },
	dialogueSkip: { group: "dialogue", label: "跳过剧情对话", badge: "[Esc]" },
} as const satisfies Record<string, ShortcutEntry>;

export type ShortcutId = keyof typeof SHORTCUTS;

export function getGuideShortcuts(
	group: ShortcutGroupId,
): readonly (ShortcutEntry & { readonly label: string; readonly badge: string })[] {
	return (Object.values(SHORTCUTS) as readonly ShortcutEntry[]).filter(
		(entry): entry is ShortcutEntry & { readonly label: string; readonly badge: string } =>
			entry.group === group && entry.label !== void 0 && entry.badge !== void 0,
	);
}

export function shortcutKeyLabel(id: ShortcutId): string {
	const entry = SHORTCUTS[id] as ShortcutEntry;
	const rawKey = typeof entry.key === "string" ? entry.key : entry.key !== void 0 ? entry.key[0] : "";
	const keyText =
		rawKey === " " ? "Space" : rawKey === "Escape" ? "Esc" : rawKey.length === 1 ? rawKey.toUpperCase() : rawKey;
	return [entry.ctrl ? "Ctrl" : "", entry.shift ? "Shift" : "", entry.alt ? "Alt" : "", keyText]
		.filter((part) => part.length > 0)
		.join("+");
}

export function shortcutTitle(id: ShortcutId, text: string): string {
	const label = shortcutKeyLabel(id);
	return label.length > 0 ? `${text} (${label})` : text;
}

export function shortcutBinding(id: ShortcutId, handle: KeyBinding["handle"]): KeyBinding {
	const entry = SHORTCUTS[id] as ShortcutEntry;
	return {
		key: entry.key,
		ctrl: entry.ctrl,
		shift: entry.shift,
		alt: entry.alt,
		inInput: entry.inInput,
		handle,
	};
}

const LEVEL_WEIGHT: Record<KeyScopeLevel, number> = {
	modal: 200,
	view: 100,
	global: 0,
};

let registeredScopes: readonly KeyScope[] = [];
let isListenerAttached = false;

export type DispatchableKeyEvent = Pick<KeyboardEvent, "key" | "target" | "preventDefault"> &
	Partial<Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "shiftKey" | "altKey">>;

function matchModifiers(event: DispatchableKeyEvent, binding: KeyBinding): boolean {
	const hasCtrl = Boolean(event.ctrlKey) || Boolean(event.metaKey);
	if (binding.ctrl !== void 0 && hasCtrl !== binding.ctrl) return false;
	if (binding.shift !== void 0 && Boolean(event.shiftKey) !== binding.shift) return false;
	if (binding.alt !== void 0 && Boolean(event.altKey) !== binding.alt) return false;
	return true;
}

function matchBinding(event: DispatchableKeyEvent, binding: KeyBinding): boolean {
	if (!matchModifiers(event, binding)) return false;
	if (binding.predicate !== void 0) return binding.predicate(event as KeyboardEvent);
	if (binding.key === void 0) return false;
	const matchKey = (target: string): boolean =>
		target === " " ? event.key === " " : target.toLowerCase() === event.key.toLowerCase();
	return typeof binding.key === "string" ? matchKey(binding.key) : binding.key.some(matchKey);
}

function isInputTarget(target: unknown): boolean {
	return (
		typeof HTMLElement !== "undefined" &&
		target instanceof HTMLElement &&
		(target.tagName === "INPUT" || target.tagName === "TEXTAREA")
	);
}

export function dispatchKeyEvent(event: DispatchableKeyEvent): boolean {
	const inputFocused = isInputTarget(event.target);
	const activeScopes = registeredScopes
		.filter((scope) => scope.active === void 0 || scope.active())
		.sort((a, b) => LEVEL_WEIGHT[b.level] - LEVEL_WEIGHT[a.level]);
	const hasActiveModal = activeScopes.some((s) => s.level === "modal");
	for (const scope of activeScopes) {
		if (hasActiveModal && scope.level === "view") break;
		for (const binding of scope.bindings) {
			if (inputFocused && binding.inInput !== true) continue;
			if (matchBinding(event, binding) && binding.handle(event as KeyboardEvent) !== false) {
				event.preventDefault();
				return true;
			}
		}
	}
	return false;
}

function ensureListener(): void {
	if (isListenerAttached || typeof window === "undefined") return;
	window.addEventListener("keydown", dispatchKeyEvent);
	isListenerAttached = true;
}

export function registerKeyScope(scope: KeyScope): () => void {
	ensureListener();
	registeredScopes = [scope, ...registeredScopes];
	return () => {
		registeredScopes = registeredScopes.filter((s) => s !== scope);
	};
}

export function useKeyScope(scope: KeyScope): void {
	onMount(() => onCleanup(registerKeyScope(scope)));
}

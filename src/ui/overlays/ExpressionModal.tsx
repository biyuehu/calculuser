import { type JSX, Show, createSignal, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { type DraftTerm, findDraftViolation, parseLambda, termToDraft } from "../../engine";
import { useKeyScope } from "../../utils/keybus";

interface ExpressionModalProps {
	readonly initialText: string;
	readonly editable: boolean;
	readonly hasSelectedTarget: boolean;
	readonly selectedIsHole: boolean;
	readonly knownIds: ReadonlySet<string>;
	readonly allowedIds: readonly string[];
	readonly allowLam: boolean;
	readonly onClose: () => void;
	readonly onApplyWhole: (draft: DraftTerm) => void;
	readonly onApplyToSelected: (draft: DraftTerm) => void;
}

export function ExpressionModal(props: ExpressionModalProps): JSX.Element {
	const [text, setText] = createSignal<string>(props.initialText);
	const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
	const [copied, setCopied] = createSignal<boolean>(false);
	let textareaRef: HTMLTextAreaElement | undefined;

	onMount(() => {
		if (textareaRef !== void 0) textareaRef.focus();
	});

	const parseAndValidate = (): DraftTerm | null => {
		const trimmed = text().trim();
		if (trimmed.length === 0) {
			setErrorMsg("表达式不能为空");
			return null;
		}
		try {
			const parsed = termToDraft(parseLambda(trimmed));
			const violation = findDraftViolation(parsed, props.knownIds, props.allowedIds, props.allowLam);
			if (violation !== null) {
				setErrorMsg(violation);
				return null;
			}
			setErrorMsg(null);
			return parsed;
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "表达式解析失败");
			return null;
		}
	};

	const handleCopy = async (): Promise<void> => {
		if (!("clipboard" in navigator)) return;
		try {
			await navigator.clipboard.writeText(text());
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch {
			// Clipboard write may be denied outside secure contexts; ignore safely.
		}
	};

	const handleApplyWhole = (): void => {
		const parsed = parseAndValidate();
		if (parsed !== null) props.onApplyWhole(parsed);
	};

	const handleApplySelected = (): void => {
		const parsed = parseAndValidate();
		if (parsed !== null) props.onApplyToSelected(parsed);
	};

	useKeyScope({
		id: "expression-modal",
		level: "modal",
		bindings: [{ key: "Escape", handle: props.onClose }],
	});

	return (
		<Portal>
			<div
				class="modal-backdrop"
				onClick={props.onClose}
				onKeyDown={(event) => event.key === "Escape" && props.onClose()}
			>
				<div
					class="modal-card"
					style={{ width: "520px" }}
					onClick={(event) => event.stopPropagation()}
					onKeyDown={(event) => {
						event.stopPropagation();
						if (event.key === "Escape") {
							event.preventDefault();
							props.onClose();
						} else if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && props.editable) {
							event.preventDefault();
							handleApplyWhole();
						}
					}}
				>
					<header style={{ display: "flex", "justify-content": "space-between", "align-items": "center" }}>
						<h3 style={{ margin: "0", "font-size": "15px", "font-weight": "700" }}>λ 表达式导入 / 导出</h3>
						<button type="button" class="icon-btn" onClick={props.onClose}>
							✕
						</button>
					</header>

					<div style={{ display: "flex", "flex-direction": "column", gap: "8px" }}>
						<span style={{ "font-size": "12px", color: "var(--text-muted)" }}>
							语法示例：λx.λy. x 或 @S @K @K（输入 \ 自动转为 λ，部件以 @ 开头）
						</span>

						<textarea
							ref={(el) => {
								textareaRef = el;
							}}
							value={text()}
							readonly={!props.editable}
							onInput={(event) => {
								const el = event.currentTarget;
								const raw = el.value;
								if (props.editable && raw.includes("\\")) {
									const cursor = el.selectionStart;
									const next = raw.replace(/\\/g, "λ");
									el.value = next;
									el.setSelectionRange(cursor, cursor);
									setText(next);
								} else setText(raw);
								if (errorMsg() !== null) setErrorMsg(null);
							}}
							rows={5}
							style={{
								background: "var(--surface-2)",
								border: "1px solid var(--border-subtle)",
								"border-radius": "8px",
								padding: "10px 12px",
								color: "var(--text-primary)",
								"font-family": "var(--font-mono)",
								"font-size": "13px",
								resize: "vertical",
							}}
						/>

						<div style={{ "min-height": "18px", "font-size": "12px", color: "var(--accent-danger)" }}>
							<Show when={errorMsg()}>{(msg) => <span>{msg()}</span>}</Show>
						</div>
					</div>

					<footer style={{ display: "flex", "justify-content": "space-between", gap: "8px", "margin-top": "4px" }}>
						<button type="button" class="icon-btn" onClick={handleCopy}>
							{copied() ? "已复制" : "复制文本"}
						</button>
						<div style={{ display: "flex", gap: "8px" }}>
							<button type="button" class="icon-btn" onClick={props.onClose}>
								关闭
							</button>
							<Show when={props.editable && props.hasSelectedTarget}>
								<button type="button" class="icon-btn" onClick={handleApplySelected}>
									{props.selectedIsHole ? "填入选中空位" : "替换选中节点"}
								</button>
							</Show>
							<Show when={props.editable}>
								<button type="button" class="icon-btn active" onClick={handleApplyWhole} title="Ctrl+Enter">
									覆盖工作台
								</button>
							</Show>
						</div>
					</footer>
				</div>
			</div>
		</Portal>
	);
}

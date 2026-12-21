import { type JSX, Show, createEffect, createMemo, createSignal } from "solid-js";
import { playFailSound, playSnapSound } from "../../audio/synth";
import { type OrderLevel, getOrderUnlockedTools, unlockAchievement } from "../../content";
import {
	type DraftTerm,
	PRINT_NAMES,
	type Path,
	type Registry,
	type Term,
	type Ty,
	collectBaseTypes,
	draftToTerm,
	findDraftViolation,
	formatTy,
	getDraftAtPath,
	inferDraftType,
	inlineCustomGadgets,
	parseDraft,
	printDraft,
	registerGadget,
	termToDraft,
} from "../../engine";
import { useUiPreferences } from "../../hooks/useUiPreferences";
import { useWorkbenchSession } from "../../hooks/useWorkbenchSession";
import {
	type CustomGadgetRecord,
	deleteCustomGadget,
	loadCustomGadgets,
	loadSeenDialogues,
	markDialogueSeen,
	saveCustomGadget,
} from "../../storage";
import { shortcutBinding, shortcutTitle, useKeyScope } from "../../utils/keybus";
import { ExpressionModal } from "../overlays/ExpressionModal";
import { SaveGadgetModal } from "../overlays/SaveGadgetModal";
import { DeliveryCounter } from "../workbench/panels/DeliveryCounter";
import { OrderSlip } from "../workbench/panels/OrderSlip";
import { PressureGauge } from "../workbench/panels/PressureGauge";
import { ShelfRail } from "../workbench/panels/ShelfRail";
import { TapeTimeline } from "../workbench/panels/TapeTimeline";
import { DraftNode } from "../workbench/term/DraftNode";
import { TermVisual } from "../workbench/term/TermVisual";
import { TypeEditorModal } from "../workbench/term/TypeEditorModal";

const BASICS_GUIDE_KEY = "__workbench_basics__";

interface StepGuideHint {
	readonly step: string;
	readonly text: string;
}

function resolveStepGuide(
	orderId: string,
	draft: DraftTerm,
	selectedPath: Path | null,
	hasHoles: boolean,
	delivered: boolean,
	runSteps: number,
): StepGuideHint | null {
	if (delivered) return null;
	if (orderId === "identity") {
		if (draft.kind === "hole" && selectedPath === null) return { step: "1/3", text: "点击画布中央的 [?] 空槽选中它" };
		if (draft.kind === "hole") return { step: "2/3", text: "点击左侧货架上的「直通管 I」（或按 I）填入空槽" };
		if (!hasHoles) return { step: "3/3", text: "点击右下角交货台（或按 Enter）完成第一单" };
	}
	if (orderId === "run_identity" && runSteps === 0)
		return { step: "1/1", text: "点击画布上发光的 [◀] 连接点，或按 Space 触发归约" };
	if (orderId === "drop_first_ki") {
		if (draft.kind === "hole")
			return { step: "1/3", text: "先点击左侧「◀ 喂入」（或按 E），把空槽拆成「左 ◀ 右」两个槽位" };
		if (hasHoles) return { step: "2/3", text: "左侧槽位填入「截留闸 K」，右侧槽位填入「直通管 I」" };
		return { step: "3/3", text: "按 Space 试运转，确认无误后按 Enter 交付" };
	}
	if (orderId === "blueprint_identity") {
		if (draft.kind === "hole") return { step: "1/3", text: "点击左侧「▢ 开槽」（或按 Q），创建一台 λ 抽象机" };
		if (hasHoles) return { step: "2/3", text: "选中槽内 [?]，点击货架顶部冒出的同色信号珠（或按 0）填入" };
		return { step: "3/3", text: "按 X 开启透视查看 λx.x，按 Enter 交付" };
	}
	return null;
}

interface WorkbenchViewProps {
	readonly active?: boolean;
	readonly order: OrderLevel;
	readonly registry: Registry;
	readonly clearedStars: ReadonlyMap<string, number>;
	readonly xRayMode: boolean;
	readonly compactCanvas: boolean;
	readonly isLastOrder: boolean;
	readonly onRecordStars: (orderId: string, stars: number) => void;
	readonly onToggleXRay: () => void;
	readonly onNextOrder: () => void;
	readonly onOpenWorkshop: () => void;
	readonly onOpenSettings: () => void;
	readonly onBackToTitle: () => void;
}

export function WorkbenchView(props: WorkbenchViewProps): JSX.Element {
	const session = useWorkbenchSession({
		order: () => props.order,
		registry: props.registry,
		clearedStars: () => props.clearedStars,
		onRecordStars: props.onRecordStars,
		xRayMode: () => props.xRayMode,
		onToggleXRay: props.onToggleXRay,
	});

	const ui = useUiPreferences();
	const [zoom, setZoom] = createSignal<number>(1);
	const [panX, setPanX] = createSignal<number>(0);
	const [panY, setPanY] = createSignal<number>(0);
	const [levelTransitioning, setLevelTransitioning] = createSignal<boolean>(false);
	const [showHint, setShowHint] = createSignal<boolean>(false);
	const [editingLamType, setEditingLamType] = createSignal<{ readonly path: Path; readonly currentTy: Ty } | null>(
		null,
	);
	const [customGadgets, setCustomGadgets] = createSignal<Record<string, CustomGadgetRecord>>(loadCustomGadgets());
	const [showSaveGadgetModal, setShowSaveGadgetModal] = createSignal<boolean>(false);
	const [showExprModal, setShowExprModal] = createSignal<boolean>(false);
	const [copiedDraft, setCopiedDraft] = createSignal<DraftTerm | null>(null);
	const [showBasicsGuide, setShowBasicsGuide] = createSignal<boolean>(!loadSeenDialogues().has(BASICS_GUIDE_KEY));

	const stepGuide = createMemo(() =>
		resolveStepGuide(
			props.order.id,
			session.draft(),
			session.selectedPath(),
			session.hasHoles(),
			session.deliveredStars() !== null,
			session.runSteps(),
		),
	);

	const dismissBasicsGuide = (): void => {
		markDialogueSeen(BASICS_GUIDE_KEY);
		setShowBasicsGuide(false);
	};

	const canEditDraft = (): boolean =>
		(props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox") &&
		session.playTerm() === null;

	const allowLam = (): boolean => props.order.mode !== "run" && props.order.allowBlueprint !== false;

	const copyDraftFragment = (fragment: DraftTerm, label: string): void => {
		setCopiedDraft(fragment);
		const text = printDraft(fragment);
		if ("clipboard" in navigator)
			navigator.clipboard.writeText(text).catch(() => {
				// Clipboard write may be denied outside secure contexts; in-app buffer still holds the fragment.
			});
		playSnapSound(1);
		session.showNotice(`已复制${label}`);
	};

	const handleCopyCurrent = (): void => {
		const activePlay = session.playTerm();
		if (activePlay !== null) {
			copyDraftFragment(termToDraft(activePlay), "当前表达式");
			return;
		}
		const selPath = session.selectedPath();
		const selectedNode = selPath !== null ? getDraftAtPath(session.draft(), selPath) : null;
		if (selectedNode !== null && selectedNode.kind !== "hole") {
			copyDraftFragment(selectedNode, selPath === "" ? "工作台表达式" : "选中模块");
			return;
		}
		if (session.draft().kind === "hole") {
			playFailSound();
			return;
		}
		copyDraftFragment(session.draft(), "工作台表达式");
	};

	const applyPastedDraft = (candidate: DraftTerm): void => {
		const violation = findDraftViolation(
			candidate,
			new Set(props.registry.keys()),
			session.shelfUnlockedIds(),
			allowLam(),
		);
		if (violation !== null) {
			playFailSound();
			session.showNotice(violation);
			return;
		}
		session.applyReplacement(candidate);
	};

	const handlePasteDraft = async (): Promise<void> => {
		if (!canEditDraft()) {
			playFailSound();
			return;
		}
		if (session.selectedPath() === null) {
			playFailSound();
			session.showNotice("请先点击选中要粘贴或替换的节点或空位");
			return;
		}
		let clipText = "";
		if ("clipboard" in navigator) {
			try {
				clipText = (await navigator.clipboard.readText()).trim();
			} catch {
				// Clipboard read may be denied; fall back to in-app copiedDraft buffer.
			}
		}
		const buffered = copiedDraft();
		if (buffered !== null && (clipText.length === 0 || clipText === printDraft(buffered))) {
			applyPastedDraft(buffered);
			return;
		}
		if (clipText.length > 0) {
			try {
				applyPastedDraft(parseDraft(clipText, session.currentScope()));
			} catch (err) {
				playFailSound();
				session.showNotice(err instanceof Error ? `粘贴解析失败：${err.message}` : "粘贴的表达式无法解析");
			}
			return;
		}
		playFailSound();
	};

	const handleOpenSaveGadget = (): void => {
		if (session.hasHoles()) return;
		setShowSaveGadgetModal(true);
	};

	const handleSaveGadget = (id: string, name?: string): void => {
		const rawTerm = draftToTerm(session.draft(), []);
		const customIds = new Set(Object.keys(customGadgets()));
		const usesCustom = (term: Term): boolean => {
			switch (term.kind) {
				case "gad":
					return customIds.has(term.id);
				case "lam":
					return usesCustom(term.body);
				case "ann":
					return usesCustom(term.term);
				case "app":
					return usesCustom(term.fn) || usesCustom(term.arg);
				default:
					return false;
			}
		};
		const nested = usesCustom(rawTerm);
		const term = inlineCustomGadgets(rawTerm, props.registry);
		const record: CustomGadgetRecord = name !== void 0 ? { id, name, term } : { id, term };
		saveCustomGadget(record);
		registerGadget(props.registry, id, term, "custom");
		setCustomGadgets(loadCustomGadgets());
		setShowSaveGadgetModal(false);
		playSnapSound(2);
		unlockAchievement("custom_smith");
		if (nested) unlockAchievement("nested_smith");
	};

	const handleExpandGadget = (gadget: CustomGadgetRecord): void => {
		session.applyReplacement(termToDraft(gadget.term));
	};

	const handleDeleteGadget = (id: string): void => {
		deleteCustomGadget(id);
		props.registry.delete(id);
		setCustomGadgets(loadCustomGadgets());
		playSnapSound(1);
	};
	let isPanning = false;
	let panStartX = 0;
	let panStartY = 0;

	createEffect(() => {
		props.order.id;
		setPanX(0);
		setPanY(0);
		setZoom(1);
		setShowHint(false);
		setLevelTransitioning(true);
		setTimeout(() => setLevelTransitioning(false), 380);
	});

	useKeyScope({
		id: "workbench-view",
		level: "view",
		active: () => props.active !== false,
		bindings: [
			shortcutBinding("escapeClose", props.onBackToTitle),
			shortcutBinding("copyDraft", handleCopyCurrent),
			shortcutBinding("pasteDraft", () => {
				void handlePasteDraft();
			}),
			shortcutBinding("openExpression", () => {
				if (props.order.mode !== "run") setShowExprModal(true);
			}),
			shortcutBinding("undo", (event) => {
				if (event.ctrlKey || !event.metaKey) session.undo();
			}),
			shortcutBinding("fillLam", () => {
				if (
					(props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox") &&
					session.playTerm() === null &&
					props.order.allowBlueprint !== false &&
					session.currentScope().length < PRINT_NAMES.length
				)
					session.fillLam();
				else playFailSound();
			}),
			shortcutBinding("fillApp", () => {
				if (
					(props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox") &&
					session.playTerm() === null
				)
					session.applyReplacement({ kind: "app", fn: { kind: "hole" }, arg: { kind: "hole" } });
				else playFailSound();
			}),
			shortcutBinding("fillI", () => {
				if (
					(props.order.mode === "build" || props.order.mode === "sandbox") &&
					session.playTerm() === null &&
					session.shelfUnlockedIds().includes("I")
				)
					session.applyReplacement({ kind: "gad", id: "I" });
				else playFailSound();
			}),
			shortcutBinding("fillS", () => {
				if (
					(props.order.mode === "build" || props.order.mode === "sandbox") &&
					session.playTerm() === null &&
					session.shelfUnlockedIds().includes("S")
				)
					session.applyReplacement({ kind: "gad", id: "S" });
				else playFailSound();
			}),
			shortcutBinding("toggleSettings", props.onOpenSettings),
			shortcutBinding("fillK", () => {
				if (
					(props.order.mode === "build" || props.order.mode === "sandbox") &&
					session.playTerm() === null &&
					session.shelfUnlockedIds().includes("K")
				)
					session.applyReplacement({ kind: "gad", id: "K" });
				else playFailSound();
			}),
			{
				predicate: (event) => !event.ctrlKey && !event.metaKey && !event.altKey && /^[0-9]$/.test(event.key),
				handle: (event) => {
					if (
						(props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox") &&
						session.playTerm() === null
					) {
						const digit = Number.parseInt(event.key, 10);
						const scope = session.currentScope();
						const targetVar = scope[scope.length - 1 - digit];
						if (targetVar !== void 0) session.applyReplacement({ kind: "var", name: targetVar });
						else playFailSound();
					}
				},
			},
			shortcutBinding("toggleXRay", props.onToggleXRay),
			shortcutBinding("toggleWorkshop", props.onOpenWorkshop),
			shortcutBinding("toggleHint", () => setShowHint(!showHint())),
			shortcutBinding("centerCanvas", () => {
				setPanX(0);
				setPanY(0);
				setZoom(1);
			}),
			shortcutBinding("zoomIn", () => {
				setZoom(Math.min(2, zoom() + 0.15));
			}),
			shortcutBinding("zoomOut", () => {
				setZoom(Math.max(0.45, zoom() - 0.15));
			}),
			shortcutBinding("resetBench", session.clearBench),
			shortcutBinding("stepBack", session.stepBackward),
			shortcutBinding("stepForward", session.stepForward),
			shortcutBinding("cyclePrev", () => session.cycleNodeFocus("left")),
			shortcutBinding("cycleNext", () => session.cycleNodeFocus("right")),
			shortcutBinding("dismantle", session.dismantleSelected),
			shortcutBinding("deliverOrNext", () => {
				if (session.deliveredStars() !== null) {
					if (!props.isLastOrder) props.onNextOrder();
				} else if ((props.order.mode === "build" || props.order.mode === "typebuild") && session.canDeliver()) {
					session.deliverOrder();
				}
			}),
			shortcutBinding("fastForward", session.fastForwardPlay),
			shortcutBinding("playStep", session.startOrStepPlay),
		],
	});

	return (
		<div class={`workshop-root ${session.deliveredStars() !== null ? "level-cleared-celebration" : ""}`}>
			<header class="top-bar">
				<button
					type="button"
					class={`order-badge-btn ${levelTransitioning() ? "level-transitioning" : ""}`}
					onClick={props.onOpenWorkshop}
				>
					<span>
						工坊 · {props.order.mode !== "sandbox" && props.order.chapter ? `第 ${props.order.chapter} 章` : "其它"}
					</span>
					<span style={{ color: "var(--accent-rose)" }}>{props.order.title}</span>
					<span style={{ color: "var(--text-muted)", "font-size": "11px" }}>▾</span>
				</button>

				<div class="media-controls">
					<button
						type="button"
						class="icon-btn"
						onClick={session.undo}
						disabled={!session.canUndo()}
						title={shortcutTitle("undo", "撤销")}
					>
						<span>↩</span>
						<span>回退</span>
					</button>
					<Show when={props.order.mode === "build" || props.order.mode === "sandbox"}>
						<button
							type="button"
							class="icon-btn"
							onClick={session.startOrStepPlay}
							disabled={session.hasHoles()}
							title={shortcutTitle("playStep", session.playTerm() === null ? "开动" : "单步")}
						>
							<span>▶</span>
							<span>{session.playTerm() === null ? "开动" : "单步"}</span>
						</button>
						<button
							type="button"
							class="icon-btn"
							onClick={session.fastForwardPlay}
							disabled={session.hasHoles()}
							title={shortcutTitle("fastForward", "快进")}
						>
							<span>⏭</span>
							<span>快进</span>
						</button>
						<Show when={session.playTerm() !== null}>
							<button
								type="button"
								class="icon-btn active"
								onClick={session.stopPlay}
								title={shortcutTitle("playStep", "停机")}
							>
								<span>■</span>
								<span>停机</span>
							</button>
						</Show>
					</Show>
					<Show when={props.order.mode === "sandbox"}>
						<button
							type="button"
							class="icon-btn"
							onClick={handleOpenSaveGadget}
							disabled={session.hasHoles()}
							title={session.hasHoles() ? "存在未填充开槽，无法保存为部件" : "定义并保存为部件"}
						>
							<span>💾</span>
							<span>存为部件</span>
						</button>
					</Show>
					<Show when={props.order.mode !== "run"}>
						<button
							type="button"
							class="icon-btn"
							onClick={() => setShowExprModal(true)}
							title={shortcutTitle("openExpression", "编辑 λ 表达式")}
						>
							<span>λ</span>
							<span>表达式</span>
						</button>
					</Show>
					<button
						type="button"
						class={`icon-btn ${session.isXRay() ? "active" : ""}`}
						onClick={session.toggleXRay}
						title={shortcutTitle("toggleXRay", "透视")}
					>
						<span>◎</span>
						<span>透视</span>
					</button>
					<button
						type="button"
						class="icon-btn"
						onClick={props.onOpenWorkshop}
						title={shortcutTitle("toggleWorkshop", "工坊")}
					>
						<span>▦</span>
						<span>工坊</span>
					</button>
					<button
						type="button"
						class="icon-btn"
						onClick={props.onOpenSettings}
						title={shortcutTitle("toggleSettings", "设置")}
					>
						<span>⚙</span>
						<span>设置</span>
					</button>
					<button
						type="button"
						class="icon-btn"
						onClick={props.onBackToTitle}
						title={shortcutTitle("escapeClose", "主页")}
					>
						<span>⌂</span>
						<span>主页</span>
					</button>
				</div>
			</header>

			<main
				class="canvas-viewport"
				onWheel={(event) => {
					if (
						(event.target as HTMLElement).closest(
							".shelf-rail, .order-slip, .delivery-counter, .tape-timeline, .about-modal, .settings-card",
						)
					)
						return;
					event.preventDefault();
					setZoom(Math.min(2, Math.max(0.45, zoom() + (event.deltaY < 0 ? 0.1 : -0.1))));
				}}
				onPointerDown={(event) => {
					if (event.target !== event.currentTarget) return;
					isPanning = true;
					panStartX = event.clientX - panX();
					panStartY = event.clientY - panY();
				}}
				onPointerMove={(event) => {
					if (!isPanning) return;
					setPanX(event.clientX - panStartX);
					setPanY(event.clientY - panStartY);
				}}
				onPointerUp={() => {
					isPanning = false;
				}}
			>
				<div
					class="canvas-transform-layer"
					style={{ transform: `translate(${panX()}px, ${panY()}px) scale(${zoom()})` }}
				>
					<div
						class={`workbench-assembly ${levelTransitioning() ? "level-transitioning" : ""} ${
							props.compactCanvas ? "compact-canvas" : ""
						}`}
					>
						<Show
							when={session.playTerm()}
							fallback={
								<DraftNode
									draft={session.draft()}
									path=""
									isTypeMode={props.order.mode === "typebuild"}
									onEditType={(path, currentTy) => setEditingLamType({ path, currentTy })}
									selectedPath={session.selectedPath() ?? void 0}
									onSelectHole={session.selectHole}
									onDismantle={session.dismantleAtPath}
								/>
							}
						>
							{(term) => (
								<TermVisual
									term={term()}
									path=""
									depth={0}
									redexPaths={session.activeRedexes()}
									onStepRedex={session.stepRedexAt}
								/>
							)}
						</Show>
					</div>
				</div>

				<Show when={session.isXRay()}>
					<div
						class="xray-pill"
						onWheel={(event) => event.stopPropagation()}
						style={{
							left:
								props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox"
									? `${ui.shelfWidth() + 24}px`
									: "16px",
							"max-width": `min(640px, max(220px, calc(100% - ${
								(props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox"
									? ui.shelfWidth() + 24
									: 16) + (ui.orderSlipCollapsed() ? 180 : ui.orderSlipWidth() + 32)
							}px)))`,
						}}
					>
						透视：{session.xRayText()}
					</div>
				</Show>

				<Show when={session.draftNotice()}>{(notice) => <div class="workbench-toast-notice">{notice()}</div>}</Show>

				<Show when={session.draftNotice() === null ? stepGuide() : null}>
					{(guide) => (
						<div class="step-guide-banner">
							<span class="step-guide-tag">STEP {guide().step}</span>
							<span>{guide().text}</span>
						</div>
					)}
				</Show>

				<Show when={showBasicsGuide() && session.playTerm() === null && session.deliveredStars() === null}>
					<aside class="basics-guide-card" aria-label="基础操作速览">
						<div class="basics-guide-header">
							<span>基础操作速览</span>
							<button type="button" class="basics-guide-close" onClick={dismissBasicsGuide}>
								知道了
							</button>
						</div>
						<ul class="basics-guide-list">
							<li>1. 先点击画布 [?] 或模块选中，再点左侧零件填入。</li>
							<li>2. [A ◀ B] 表示把右边的 B 喂给左边的 A；发光的 [◀] 点击即可归约。</li>
							<li>3. 习惯直接写表达式可按 [/] 编辑 λ 文本（输入 \ 自动转 λ）。</li>
						</ul>
					</aside>
				</Show>

				<Show when={props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox"}>
					<ShelfRail
						width={ui.shelfWidth()}
						onResize={ui.setShelfWidth}
						unlockedIds={
							props.order.mode === "build" || props.order.mode === "sandbox" ? session.shelfUnlockedIds() : []
						}
						customGadgets={props.order.mode === "sandbox" ? Object.values(customGadgets()) : []}
						lockedCount={props.order.mode === "build" ? session.shelfLockedCount() : 0}
						scopeVariables={session.currentScope()}
						atoms={props.order.mode === "build" || props.order.mode === "sandbox" ? props.order.atoms : []}
						allowBlueprint={
							props.order.mode === "build" || props.order.mode === "sandbox" ? props.order.allowBlueprint : true
						}
						canAddLam={session.currentScope().length < PRINT_NAMES.length}
						hasSelectedHole={session.selectedPath() !== null && session.playTerm() === null}
						onFillGad={(id) => session.applyReplacement({ kind: "gad", id })}
						onFillVar={(name) => session.applyReplacement({ kind: "var", name })}
						onFillAtom={(name) => session.applyReplacement({ kind: "atom", name })}
						onFillLam={session.fillLam}
						onFillApp={() => session.applyReplacement({ kind: "app", fn: { kind: "hole" }, arg: { kind: "hole" } })}
						onExpandGadget={handleExpandGadget}
						onDeleteGadget={handleDeleteGadget}
					/>
				</Show>

				<Show when={props.order.mode === "run" ? props.order : null}>
					{(runOrder) => (
						<PressureGauge
							currentSteps={session.runSteps()}
							maxBudget={runOrder().stepBudget}
							hasExploded={session.runFailed()}
							rightOffset={ui.orderSlipWidth() + 24}
							onReset={session.clearBench}
						/>
					)}
				</Show>

				<OrderSlip
					order={props.order}
					rejected={session.rejected() ?? void 0}
					typeError={session.typeError() ?? void 0}
					runSteps={session.runSteps()}
					runFailed={session.runFailed()}
					transitioning={levelTransitioning()}
					showHint={showHint()}
					onToggleHint={() => setShowHint(!showHint())}
				/>

				<DeliveryCounter
					mode={props.order.mode}
					canDeliver={session.canDeliver()}
					delivered={props.order.mode !== "sandbox" && session.deliveredStars() !== null}
					stars={session.deliveredStars() ?? 0}
					countValue={props.order.mode === "run" ? session.runSteps() : session.partCount()}
					targetValue={
						props.order.mode === "run"
							? props.order.stepBudget
							: props.order.mode === "sandbox"
								? 0
								: props.order.parSize
					}
					note={props.order.note}
					isLastOrder={props.isLastOrder}
					rejected={props.order.mode !== "sandbox" && (session.rejected() !== null || session.typeError() !== null)}
					rejectReason={session.typeError() ?? (session.rejected() !== null ? "未能通过客人测试用例" : void 0)}
					unlocksToolIds={getOrderUnlockedTools(props.order)}
					onDeliver={props.order.mode === "sandbox" ? session.startOrStepPlay : session.deliverOrder}
					onNextOrder={props.onNextOrder}
				/>

				<div
					class="zoom-controls"
					style={{
						left:
							props.order.mode === "build" || props.order.mode === "typebuild" || props.order.mode === "sandbox"
								? `${ui.shelfWidth() + 24}px`
								: "16px",
					}}
				>
					<button type="button" class="icon-btn" onClick={() => setZoom(Math.min(2, zoom() + 0.15))}>
						＋
					</button>
					<button type="button" class="icon-btn" onClick={() => setZoom(Math.max(0.45, zoom() - 0.15))}>
						－
					</button>
					<button
						type="button"
						class="icon-btn"
						onClick={() => {
							setZoom(1);
							setPanX(0);
							setPanY(0);
						}}
					>
						⌖
					</button>
					<Show when={props.order.mode === "run"}>
						<button type="button" class="icon-btn" onClick={session.clearBench}>
							↺
						</button>
					</Show>
				</div>

				<Show when={session.tape().length > 1 && session.playTerm() !== null}>
					<TapeTimeline
						currentIndex={session.tapeIndex()}
						totalSteps={session.tape().length - 1}
						onJumpToStep={session.jumpToTapeIndex}
						onStepBack={session.stepBackward}
						onStepForward={session.stepForward}
						onRewind={() => session.jumpToTapeIndex(0)}
					/>
				</Show>

				<Show when={props.order.mode === "typebuild" ? props.order : null}>
					{(_) => {
						const inferred = createMemo(() => inferDraftType(session.draft(), props.registry));
						return <div class="typebuild-footer-pill">⊢ {inferred().ty ? formatTy(inferred().ty as Ty) : "?"}</div>;
					}}
				</Show>

				<Show when={editingLamType()}>
					{(info) => (
						<TypeEditorModal
							currentTy={info().currentTy}
							baseTypes={props.order.mode === "typebuild" ? collectBaseTypes(props.order.targetTy) : []}
							onConfirm={(newTy) => {
								session.updateLamTypeAtPath(info().path, newTy);
								setEditingLamType(null);
							}}
							onClose={() => setEditingLamType(null)}
						/>
					)}
				</Show>

				<Show when={showSaveGadgetModal() && !session.hasHoles()}>
					<SaveGadgetModal
						currentTerm={inlineCustomGadgets(draftToTerm(session.draft(), []), props.registry)}
						registry={props.registry}
						existingGadgetIds={Object.keys(customGadgets())}
						onClose={() => setShowSaveGadgetModal(false)}
						onSave={handleSaveGadget}
					/>
				</Show>

				<Show when={showExprModal()}>
					{(_) => {
						const activePlay = session.playTerm();
						const initialText = printDraft(activePlay !== null ? termToDraft(activePlay) : session.draft());
						const selPath = session.selectedPath();
						const selNode = selPath !== null ? getDraftAtPath(session.draft(), selPath) : null;
						return (
							<ExpressionModal
								initialText={initialText}
								editable={canEditDraft()}
								hasSelectedTarget={selPath !== null}
								selectedIsHole={selNode !== null && selNode.kind === "hole"}
								selectedEnv={session.currentScope()}
								knownIds={new Set(props.registry.keys())}
								allowedIds={session.shelfUnlockedIds()}
								allowLam={allowLam()}
								onClose={() => setShowExprModal(false)}
								onApplyWhole={(nextDraft) => {
									session.replaceWholeDraft(nextDraft);
									setShowExprModal(false);
								}}
								onApplyToSelected={(nextDraft) => {
									session.applyReplacement(nextDraft);
									setShowExprModal(false);
								}}
							/>
						);
					}}
				</Show>
			</main>
		</div>
	);
}

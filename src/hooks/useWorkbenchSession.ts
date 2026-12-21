import { type Accessor, createEffect, createMemo, onCleanup, onMount, untrack } from "solid-js";
import { type OrderLevel, unlockAchievement } from "../content";
import {
	type DraftTerm,
	type GadgetId,
	type Path,
	type Registry,
	type Term,
	type Ty,
	type VarName,
	draftToTerm,
	printXRayTerm,
} from "../engine";
import { loadLevelDrafts } from "../storage";
import type { RejectedInfo } from "../ui/workbench/panels/OrderSlip";
import { useDraftWorkbench } from "./useDraftWorkbench";
import { useOrderDelivery } from "./useOrderDelivery";
import { useTapePlayback } from "./useTapePlayback";

interface WorkbenchSessionOptions {
	readonly order: Accessor<OrderLevel>;
	readonly registry: Registry;
	readonly judgeMode: Accessor<boolean>;
	readonly clearedStars: Accessor<ReadonlyMap<string, number>>;
	readonly onRecordStars: (orderId: string, stars: number) => void;
	readonly xRayMode: Accessor<boolean>;
	readonly onToggleXRay: () => void;
}

interface WorkbenchSession {
	readonly draft: Accessor<DraftTerm>;
	readonly selectedPath: Accessor<Path | null>;
	readonly playTerm: Accessor<Term | null>;
	readonly tape: Accessor<readonly Term[]>;
	readonly tapeIndex: Accessor<number>;
	readonly activeRedexes: Accessor<readonly Path[]>;
	readonly isXRay: Accessor<boolean>;
	readonly xRayText: Accessor<string>;
	readonly shelfUnlockedIds: Accessor<readonly GadgetId[]>;
	readonly shelfLockedCount: Accessor<number>;
	readonly currentScope: Accessor<readonly VarName[]>;
	readonly rejected: Accessor<RejectedInfo | null>;
	readonly deliveredStars: Accessor<number | null>;
	readonly partCount: Accessor<number>;
	readonly runSteps: Accessor<number>;
	readonly runFailed: Accessor<boolean>;
	readonly canUndo: Accessor<boolean>;
	readonly draftNotice: Accessor<string | null>;
	readonly typeError: Accessor<string | null>;
	readonly hasHoles: Accessor<boolean>;
	readonly canDeliver: Accessor<boolean>;
	readonly applyReplacement: (replacement: DraftTerm) => void;
	readonly replaceWholeDraft: (nextDraft: DraftTerm) => void;
	readonly showNotice: (message: string) => void;
	readonly dismantleAtPath: (path: Path) => void;
	readonly dismantleSelected: () => void;
	readonly cycleHoleFocus: (direction: "left" | "right") => void;
	readonly fillLam: () => void;
	readonly updateLamTypeAtPath: (path: Path, ty?: Ty) => void;
	readonly jumpToTapeIndex: (targetIndex: number) => void;
	readonly stepBackward: () => void;
	readonly stepForward: () => void;
	readonly undo: () => void;
	readonly clearBench: () => void;
	readonly startOrStepPlay: () => void;
	readonly fastForwardPlay: () => void;
	readonly stepRedexAt: (path: Path) => void;
	readonly stopPlay: () => void;
	readonly toggleXRay: () => void;
	readonly selectHole: (path: Path) => void;
	readonly deliverOrder: () => void;
}

export function useWorkbenchSession(options: WorkbenchSessionOptions): WorkbenchSession {
	const delivery = useOrderDelivery({
		order: options.order,
		registry: options.registry,
		judgeMode: options.judgeMode,
		clearedStars: options.clearedStars,
		onRecordStars: options.onRecordStars,
		xRayMode: options.xRayMode,
	});

	const draftBench = useDraftWorkbench({
		orderId: () => options.order().id,
		onDraftMutated: () => {
			delivery.resetDelivery();
			tapePlay.stopPlay();
		},
	});

	const getExecutableTerm = (): Term | null => {
		if (draftBench.hasHoles()) return null;
		const order = options.order();
		if (order.mode === "sandbox") return draftToTerm(draftBench.draft(), []);
		if (order.mode !== "build") return null;
		return order.tests[0].args.reduce<Term>(
			(fn, arg) => ({ kind: "app", fn, arg }),
			draftToTerm(draftBench.draft(), []),
		);
	};

	const tapePlay = useTapePlayback({
		order: options.order,
		registry: options.registry,
		getExecutableTerm,
		onRunPass: () => delivery.deliverRunSuccess(),
		onRunExceeded: () => delivery.deliverRunExceeded(),
	});

	const runFailed = createMemo(() => {
		const order = options.order();
		return order.mode === "run" && delivery.deliveredStars() === null && tapePlay.tapeIndex() >= order.stepBudget;
	});

	let undoCount = 0;

	const recordUndoAction = (): void => {
		undoCount += 1;
		if (undoCount >= 10) unlockAchievement("undo_maniac");
	};

	const undo = (): void => {
		if (options.order().mode === "run" || tapePlay.playTerm() !== null) {
			if (tapePlay.canUndoTape()) recordUndoAction();
			tapePlay.undoTape();
			return;
		}
		if (draftBench.canUndoDraft()) recordUndoAction();
		draftBench.undoDraft();
	};

	const stepBackward = (): void => {
		if (tapePlay.tapeIndex() > 0) recordUndoAction();
		tapePlay.stepBackward();
	};

	const clearBench = (): void => {
		const order = options.order();
		if (order.mode === "run") {
			tapePlay.resetTape(order.initialTerm);
			delivery.resetDelivery();
			return;
		}
		draftBench.clearBenchDraft();
	};

	const canDeliver = (): boolean => {
		const ord = options.order();
		if (ord.mode === "typebuild" && ord.uninhabited === true && draftBench.draft().kind === "hole") return true;
		return (ord.mode === "build" || ord.mode === "typebuild" || ord.mode === "sandbox") && !draftBench.hasHoles();
	};

	const deliverOrder = (): void => {
		if (!canDeliver()) return;
		delivery.deliverBuildOrder(draftBench.draft(), draftBench.partCount());
		draftBench.flushDraft();
	};

	const xRayText = createMemo((): string => {
		try {
			const term = tapePlay.playTerm();
			return printXRayTerm(term !== null ? term : draftToTerm(draftBench.draft(), []), options.registry);
		} catch {
			return "装置尚有空槽未填满";
		}
	});

	createEffect(() => {
		const order = options.order();
		undoCount = 0;
		draftBench.flushDraft();
		const stars = untrack(() => options.clearedStars().get(order.id));
		delivery.resetDelivery();
		if (order.mode === "run") {
			tapePlay.resetTape(order.initialTerm);
			return;
		}
		const initialDraft = loadLevelDrafts()[order.id] ?? { kind: "hole" };
		draftBench.loadDraft(initialDraft);
		tapePlay.stopPlay();
		delivery.syncInitialDelivery(initialDraft, stars);
	});

	onMount(() => {
		window.addEventListener("beforeunload", draftBench.flushDraft);
	});
	onCleanup(() => {
		window.removeEventListener("beforeunload", draftBench.flushDraft);
		draftBench.flushDraft();
	});

	return {
		draft: draftBench.draft,
		selectedPath: draftBench.selectedPath,
		playTerm: tapePlay.playTerm,
		tape: tapePlay.tape,
		tapeIndex: tapePlay.tapeIndex,
		activeRedexes: tapePlay.activeRedexes,
		isXRay: options.xRayMode,
		xRayText,
		shelfUnlockedIds: delivery.shelfUnlockedIds,
		shelfLockedCount: delivery.shelfLockedCount,
		currentScope: draftBench.currentScope,
		rejected: delivery.rejected,
		typeError: delivery.typeError,
		deliveredStars: delivery.deliveredStars,
		partCount: draftBench.partCount,
		runSteps: tapePlay.runSteps,
		runFailed,
		draftNotice: draftBench.draftNotice,
		canUndo: () => (tapePlay.playTerm() !== null ? tapePlay.canUndoTape() : draftBench.canUndoDraft()),
		hasHoles: draftBench.hasHoles,
		canDeliver,
		applyReplacement: draftBench.applyReplacement,
		replaceWholeDraft: draftBench.replaceWholeDraft,
		showNotice: draftBench.showNotice,
		dismantleAtPath: draftBench.dismantleAtPath,
		dismantleSelected: draftBench.dismantleSelected,
		cycleHoleFocus: draftBench.cycleHoleFocus,
		fillLam: draftBench.fillLam,
		updateLamTypeAtPath: draftBench.updateLamTypeAtPath,
		jumpToTapeIndex: tapePlay.jumpToTapeIndex,
		stepBackward,
		stepForward: tapePlay.stepForward,
		undo,
		clearBench,
		startOrStepPlay: tapePlay.startOrStepPlay,
		fastForwardPlay: tapePlay.fastForwardPlay,
		stepRedexAt: tapePlay.stepRedexAt,
		stopPlay: tapePlay.stopPlay,
		toggleXRay: options.onToggleXRay,
		selectHole: draftBench.selectHole,
		deliverOrder,
	};
}

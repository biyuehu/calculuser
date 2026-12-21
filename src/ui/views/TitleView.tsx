import { type JSX, createSignal } from "solid-js";
import { playSnapSound, playSplitSound } from "../../audio/synth";
import { shortcutBinding, shortcutTitle, useKeyScope } from "../../utils/keybus";

interface TitleViewProps {
	readonly continueOrderCode: string;
	readonly onStart: () => void;
	readonly onOpenSandbox: () => void;
	readonly onOpenWorkshop: () => void;
	readonly onOpenSettings: () => void;
	readonly onOpenAbout: () => void;
	readonly onSecretPeek: () => void;
}

export function TitleView(props: TitleViewProps): JSX.Element {
	const [isStarting, setIsStarting] = createSignal<boolean>(false);

	const handleStart = (): void => {
		if (isStarting()) return;
		setIsStarting(true);
		playSnapSound(2);
		props.onStart();
	};

	useKeyScope({
		id: "title-view",
		level: "view",
		bindings: [
			{ key: [" ", "Enter"], handle: handleStart },
			shortcutBinding("toggleSettings", props.onOpenSettings),
			shortcutBinding("toggleWorkshop", props.onOpenWorkshop),
		],
	});

	return (
		<div class={`title-screen-container ${isStarting() ? "title-exit" : ""}`}>
			<div class={`title-card ${isStarting() ? "title-exit" : ""}`}>
				<header class="title-header">
					<img src="/icon.png" alt="Calculuser — λ-Calculus Puzzle Game" class="title-logo" />
					<h1 class="title-wordmark">Calculuser</h1>
				</header>

				<div class="title-actions">
					<button
						type="button"
						class="title-primary-btn"
						onClick={handleStart}
						disabled={isStarting()}
						title="Enter / Space"
					>
						<span>▶</span>
						<span>{props.continueOrderCode === "1.1" ? "开始体验" : `继续关卡 · ${props.continueOrderCode}`}</span>
					</button>

					<button type="button" class="title-sandbox-btn" onClick={props.onOpenSandbox} disabled={isStarting()}>
						<span>⚙</span>
						<span>自由沙盒实验台</span>
					</button>

					<div class="title-secondary-row">
						<button
							type="button"
							class="icon-btn"
							onClick={props.onOpenWorkshop}
							title={shortcutTitle("toggleWorkshop", "工坊总览")}
						>
							<span>▦</span>
							<span>工坊总览</span>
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
						<button type="button" class="icon-btn" onClick={props.onOpenAbout}>
							<span>ℹ</span>
							<span>关于</span>
						</button>
					</div>
				</div>
			</div>
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: <explanation> */}
			<span
				class="title-secret-dot"
				onClick={() => {
					playSplitSound();
					props.onSecretPeek();
				}}
			/>
		</div>
	);
}

import { type JSX, Show } from "solid-js";
import { getGadgetMeta } from "../../../content";
import { type DraftTerm, type Path, type Ty, any, formatTy } from "../../../engine";
import { getVariableColor } from "../../../styles";

interface DraftNodeProps {
	readonly draft: DraftTerm;
	readonly path: Path;
	readonly selectedPath?: Path;
	readonly isTypeMode?: boolean;
	readonly onEditType?: (path: Path, currentTy: Ty) => void;
	readonly onSelectHole: (path: Path) => void;
	readonly onDismantle: (path: Path) => void;
	readonly onCopyNode: (path: Path) => void;
}

export function DraftNode(props: DraftNodeProps): JSX.Element {
	const handleDismantle = (event: MouseEvent): void => {
		event.preventDefault();
		event.stopPropagation();
		props.onDismantle(props.path);
	};

	const handleNodePointerDown = (event: PointerEvent): void => {
		if (event.button !== 0) return;
		event.stopPropagation();
		props.onSelectHole(props.path);
		if (event.ctrlKey || event.metaKey) {
			event.preventDefault();
			props.onCopyNode(props.path);
		}
	};

	const isSelected = (): boolean => props.path === props.selectedPath;

	return (
		<>
			{(() => {
				const node = props.draft;
				switch (node.kind) {
					case "hole":
						return (
							<button
								type="button"
								class={`slot-hole ${props.path === props.selectedPath ? "selected" : ""}`}
								onClick={() => props.onSelectHole(props.path)}
								aria-label="Empty slot"
							>
								?
							</button>
						);
					case "var":
						return (
							<span
								class={`signal-orb ${isSelected() ? "node-selected" : ""}`}
								onPointerDown={handleNodePointerDown}
								onContextMenu={handleDismantle}
								style={{
									background: getVariableColor(node.name),
									"--orb-glow": getVariableColor(node.name),
								}}
							/>
						);
					case "atom":
						return (
							<span
								class={`atom-token ${isSelected() ? "node-selected" : ""}`}
								onPointerDown={handleNodePointerDown}
								onContextMenu={handleDismantle}
							>
								{node.name}
							</span>
						);
					case "gad": {
						const meta = getGadgetMeta(node.id);
						return (
							<span
								class={`gadget-token ${isSelected() ? "node-selected" : ""}`}
								title={meta.name}
								onPointerDown={handleNodePointerDown}
								onContextMenu={handleDismantle}
							>
								<span class={`gadget-glyph ${meta.shape}`} style={{ background: meta.accent }}>
									{meta.symbol}
								</span>
								<span class="gadget-token-label">{meta.name}</span>
							</span>
						);
					}
					case "lam":
						return (
							<span
								class={`machine-lam ${isSelected() ? "node-selected" : ""}`}
								onPointerDown={handleNodePointerDown}
								onContextMenu={handleDismantle}
								style={{ "--socket-color": getVariableColor(node.param) }}
							>
								<span class="machine-socket">
									<span
										class="signal-orb"
										style={{
											background: getVariableColor(node.param),
											"--orb-glow": getVariableColor(node.param),
										}}
									/>
									<Show when={props.isTypeMode}>
										<button
											type="button"
											class="lam-type-badge"
											onClick={(event) => {
												event.stopPropagation();
												props.onEditType?.(props.path, node.ty ?? any);
											}}
										>
											{formatTy(node.ty ?? any)}
										</button>
									</Show>
								</span>
								<span class="machine-chamber">
									<DraftNode
										draft={node.body}
										path={`${props.path}b`}
										isTypeMode={props.isTypeMode}
										onEditType={props.onEditType}
										selectedPath={props.selectedPath}
										onSelectHole={props.onSelectHole}
										onDismantle={props.onDismantle}
										onCopyNode={props.onCopyNode}
									/>
								</span>
							</span>
						);
					case "app":
						return (
							<span
								class={`machine-app ${isSelected() ? "node-selected" : ""}`}
								onPointerDown={handleNodePointerDown}
								onContextMenu={handleDismantle}
							>
								<DraftNode
									draft={node.fn}
									path={`${props.path}f`}
									isTypeMode={props.isTypeMode}
									onEditType={props.onEditType}
									selectedPath={props.selectedPath}
									onSelectHole={props.onSelectHole}
									onDismantle={props.onDismantle}
									onCopyNode={props.onCopyNode}
								/>
								<span class="feed-connector">◀</span>
								<DraftNode
									draft={node.arg}
									path={`${props.path}a`}
									isTypeMode={props.isTypeMode}
									onEditType={props.onEditType}
									selectedPath={props.selectedPath}
									onSelectHole={props.onSelectHole}
									onDismantle={props.onDismantle}
									onCopyNode={props.onCopyNode}
								/>
							</span>
						);
				}
			})()}
		</>
	);
}

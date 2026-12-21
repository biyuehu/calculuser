import { describe, expect, it, vi } from "vitest";
import { dispatchKeyEvent, registerKeyScope, shortcutBinding, shortcutTitle } from "../src/utils/keybus";

describe("keybus", () => {
	it("prioritizes modal scope over view scope and suppresses view on modal active", () => {
		const modalEsc = vi.fn();
		const viewEsc = vi.fn();

		const unregisterView = registerKeyScope({
			id: "view",
			level: "view",
			bindings: [{ key: "Escape", handle: viewEsc }],
		});

		const unregisterModal = registerKeyScope({
			id: "modal",
			level: "modal",
			bindings: [{ key: "Escape", handle: modalEsc }],
		});

		const preventDefault = vi.fn();
		dispatchKeyEvent({ key: "Escape", target: null, preventDefault });
		expect(modalEsc).toHaveBeenCalledTimes(1);
		expect(viewEsc).not.toHaveBeenCalled();
		expect(preventDefault).toHaveBeenCalledTimes(1);

		unregisterModal();
		unregisterView();
	});

	it("prevents view scope execution when an active modal exists even if unhandled by modal", () => {
		const viewSpace = vi.fn();

		const unregisterView = registerKeyScope({
			id: "view",
			level: "view",
			bindings: [{ key: " ", handle: viewSpace }],
		});

		const unregisterModal = registerKeyScope({
			id: "modal",
			level: "modal",
			bindings: [{ key: "Escape", handle: vi.fn() }],
		});

		const preventDefault = vi.fn();
		dispatchKeyEvent({ key: " ", target: null, preventDefault });
		expect(viewSpace).not.toHaveBeenCalled();

		unregisterModal();
		dispatchKeyEvent({ key: " ", target: null, preventDefault });
		expect(viewSpace).toHaveBeenCalledTimes(1);

		unregisterView();
	});

	it("respects active condition", () => {
		let active = false;
		const action = vi.fn();
		const unregister = registerKeyScope({
			id: "conditional",
			level: "view",
			active: () => active,
			bindings: [{ key: "Enter", handle: action }],
		});

		const preventDefault = vi.fn();
		dispatchKeyEvent({ key: "Enter", target: null, preventDefault });
		expect(action).not.toHaveBeenCalled();

		active = true;
		dispatchKeyEvent({ key: "Enter", target: null, preventDefault });
		expect(action).toHaveBeenCalledTimes(1);

		unregister();
	});

	it("gates input targets unless inInput is enabled and matches modifiers", () => {
		class FakeElement {
			public readonly tagName = "TEXTAREA";
		}
		const prevHTMLElement = globalThis.HTMLElement;
		(globalThis as unknown as { HTMLElement: unknown }).HTMLElement = FakeElement;
		const fakeTextarea = new FakeElement();
		const viewAction = vi.fn();
		const modalEsc = vi.fn();
		const modalSubmit = vi.fn();

		const unregisterView = registerKeyScope({
			id: "view",
			level: "view",
			bindings: [shortcutBinding("fillLam", viewAction)],
		});
		const unregisterModal = registerKeyScope({
			id: "modal",
			level: "modal",
			bindings: [shortcutBinding("escapeClose", modalEsc), shortcutBinding("modalSubmit", modalSubmit)],
		});

		try {
			const preventDefault = vi.fn();
			expect(dispatchKeyEvent({ key: "q", target: fakeTextarea as unknown as EventTarget, preventDefault })).toBe(
				false,
			);
			expect(viewAction).not.toHaveBeenCalled();

			expect(
				dispatchKeyEvent({
					key: "Enter",
					ctrlKey: true,
					target: fakeTextarea as unknown as EventTarget,
					preventDefault,
				}),
			).toBe(true);
			expect(modalSubmit).toHaveBeenCalledTimes(1);

			expect(dispatchKeyEvent({ key: "Escape", target: fakeTextarea as unknown as EventTarget, preventDefault })).toBe(
				true,
			);
			expect(modalEsc).toHaveBeenCalledTimes(1);
			expect(shortcutTitle("openExpression", "编辑 λ 表达式")).toBe("编辑 λ 表达式 (/)");
		} finally {
			unregisterModal();
			unregisterView();
			(globalThis as unknown as { HTMLElement: unknown }).HTMLElement = prevHTMLElement;
		}
	});
});

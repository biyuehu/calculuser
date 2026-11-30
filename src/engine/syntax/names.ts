export const PRINT_NAMES = [
	"x",
	"y",
	"z",
	"u",
	"v",
	"w",
	"a",
	"b",
	"c",
	"d",
	"e",
	"f",
	"g",
	"h",
	"i",
	"j",
	"k",
	"l",
	"m",
	"n",
	"o",
	"p",
	"q",
	"r",
	"s",
	"t",
] as const;

export type VarName = (typeof PRINT_NAMES)[number];

export function varNameAtDepth(depth: number): VarName {
	return PRINT_NAMES[((depth % PRINT_NAMES.length) + PRINT_NAMES.length) % PRINT_NAMES.length];
}

import { Category, DiceState } from "@/types/game";

export const SERVED_ELIGIBLE_CATEGORIES: Category[] = [
    "minorStraight",
    "majorStraight",
    "full",
    "poker",
];

export function isServido(rollsLeft: number): boolean {
    // Primera tirada: rollsLeft pasa de 3 a 2
    return rollsLeft === 2;
}

function hasConsecutive(sortedUnique: number[], length: number): boolean {
    if (sortedUnique.length < length) return false;
    let count = 1;
    for (let i = 0; i < sortedUnique.length - 1; i++) {
        if (sortedUnique[i + 1] === sortedUnique[i] + 1) {
            count++;
            if (count >= length) return true;
        } else {
            count = 1;
        }
    }
    return false;
}

export function calculatePotentialScores(
    dice: DiceState[],
    scorecard?: Partial<Record<Category, number>>,
    rollsLeft?: number
): Partial<Record<Category, number>> {
    const values = dice.map((d) => d.value).sort((a, b) => a - b);
    const counts = values.reduce((acc, v) => {
        acc[v] = (acc[v] || 0) + 1;
        return acc;
    }, {} as Record<number, number>);

    const scores: Partial<Record<Category, number>> = {
        ones: (counts[1] || 0) * 1,
        twos: (counts[2] || 0) * 2,
        threes: (counts[3] || 0) * 3,
        fours: (counts[4] || 0) * 4,
        fives: (counts[5] || 0) * 5,
        sixes: (counts[6] || 0) * 6,
        minorStraight: 0,
        majorStraight: 0,
        full: 0,
        poker: 0,
        generala: 0,
        doubleGenerala: 0,
        chance: values.reduce((a, b) => a + b, 0),
    };

    const uniqueValues = Array.from(new Set(values));
    const uniqueStr = uniqueValues.join("");

    // Escaleras (1-2-3-4-5, 2-3-4-5-6 y variante clásica 1-3-4-5-6)
    const isMajorStraight =
        uniqueStr === "12345" ||
        uniqueStr === "23456" ||
        uniqueStr === "13456" ||
        hasConsecutive(uniqueValues, 5);

    const isMinorStraight = hasConsecutive(uniqueValues, 4);

    const servedBonus = rollsLeft !== undefined && isServido(rollsLeft) ? 5 : 0;

    if (isMajorStraight) {
        scores.majorStraight = 20 + servedBonus;
    }
    if (isMinorStraight) {
        scores.minorStraight = 15 + servedBonus;
    }

    const countsList = Object.values(counts).sort((a, b) => b - a);
    const hasFirstGenerala =
        scorecard !== undefined &&
        scorecard.generala !== undefined &&
        scorecard.generala > 0;

    if (countsList[0] === 5) {
        scores.generala = 50;
        scores.doubleGenerala = hasFirstGenerala ? 100 : 0;
        scores.poker = 40 + servedBonus;
        scores.full = 30 + servedBonus;
    } else if (countsList[0] === 4) {
        scores.poker = 40 + servedBonus;
    } else if (countsList[0] === 3 && countsList[1] === 2) {
        scores.full = 30 + servedBonus;
    }

    return scores;
}

export interface DetectedHand {
    category: Category;
    label: string;
    score: number;
    isServed: boolean;
    tier: "epic" | "great" | "good";
}

export function detectBestHand(
    dice: DiceState[],
    rollsLeft: number,
    variants: { minorStraight?: boolean; doubleGenerala?: boolean },
    scorecard?: Partial<Record<Category, number>>
): DetectedHand | null {
    if (rollsLeft === 3) return null;
    const pot = calculatePotentialScores(dice, scorecard, rollsLeft);
    const served = isServido(rollsLeft);

    const isOpen = (cat: Category) => scorecard?.[cat] === undefined;

    if (variants.doubleGenerala && isOpen("doubleGenerala") && (pot.doubleGenerala ?? 0) > 0) {
        return { category: "doubleGenerala", label: "¡DOBLE GENERALA!", score: 100, isServed: false, tier: "epic" };
    }
    if (isOpen("generala") && (pot.generala ?? 0) > 0) {
        return { category: "generala", label: "¡GENERALA!", score: 50, isServed: served, tier: "epic" };
    }
    if (isOpen("poker") && (pot.poker ?? 0) > 0) {
        return { category: "poker", label: served ? "¡PÓKER SERVIDO!" : "¡Póker!", score: pot.poker!, isServed: served, tier: "great" };
    }
    if (isOpen("full") && (pot.full ?? 0) > 0) {
        return { category: "full", label: served ? "¡FULL SERVIDO!" : "¡Full House!", score: pot.full!, isServed: served, tier: "great" };
    }
    if (isOpen("majorStraight") && (pot.majorStraight ?? 0) > 0) {
        return { category: "majorStraight", label: served ? "¡ESCALERA SERVIDA!" : "¡Escalera Mayor!", score: pot.majorStraight!, isServed: served, tier: "good" };
    }
    if (variants.minorStraight && isOpen("minorStraight") && (pot.minorStraight ?? 0) > 0) {
        return { category: "minorStraight", label: served ? "¡Escalera Menor Servida!" : "Escalera Menor", score: pot.minorStraight!, isServed: served, tier: "good" };
    }
    return null;
}

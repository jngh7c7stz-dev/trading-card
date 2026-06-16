import Decimal from "decimal.js";
import { canonical, decimal } from "./decimal";

export type TradeSide = "BUY" | "SELL";

export type PositionTrade = {
  side: TradeSide;
  quantity: string;
  price: string;
  fee: string;
};

export type CalculatedPosition = {
  quantity: string;
  averageCost: string;
  realizedPnl: string;
  totalCostBasis: string;
};

// MVP stores calculated position outputs at 8 decimal places until
// per-field reporting scales are introduced.
const POSITION_DECIMAL_PLACES = 8;
const PLAIN_DECIMAL_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function calculatePosition(trades: PositionTrade[]): CalculatedPosition {
  let quantity = decimal(0);
  let totalCostBasis = decimal(0);
  let realizedPnl = decimal(0);

  for (const trade of trades) {
    const tradeQuantity = positiveDecimal(trade.quantity, "quantity");
    const price = positiveDecimal(trade.price, "price");
    const fee = nonnegativeDecimal(trade.fee, "fee");

    if (trade.side === "BUY") {
      quantity = quantity.plus(tradeQuantity);
      totalCostBasis = totalCostBasis.plus(tradeQuantity.times(price)).plus(fee);
      continue;
    }

    if (trade.side !== "SELL") {
      throw new Error("trade side must be BUY or SELL");
    }

    if (tradeQuantity.gt(quantity)) {
      throw new Error("cannot sell more shares than the current long position");
    }

    const averageCost = currentAverageCost(quantity, totalCostBasis);
    const removedCostBasis = averageCost.times(tradeQuantity);
    const realizedProceeds = tradeQuantity.times(price).minus(fee);

    realizedPnl = realizedPnl.plus(realizedProceeds.minus(removedCostBasis));
    quantity = quantity.minus(tradeQuantity);
    totalCostBasis = quantity.isZero()
      ? decimal(0)
      : totalCostBasis.minus(removedCostBasis);
  }

  return {
    quantity: canonical(quantity, POSITION_DECIMAL_PLACES),
    averageCost: canonical(
      currentAverageCost(quantity, totalCostBasis),
      POSITION_DECIMAL_PLACES,
    ),
    realizedPnl: canonical(realizedPnl, POSITION_DECIMAL_PLACES),
    totalCostBasis: canonical(totalCostBasis, POSITION_DECIMAL_PLACES),
  };
}

function currentAverageCost(
  quantity: Decimal,
  totalCostBasis: Decimal,
): Decimal {
  return quantity.isZero() ? decimal(0) : totalCostBasis.div(quantity);
}

function positiveDecimal(value: string, fieldName: string): Decimal {
  const parsed = finiteDecimal(value, fieldName);

  if (!parsed.gt(0)) {
    throw new Error(`${fieldName} must be positive`);
  }

  return parsed;
}

function nonnegativeDecimal(value: string, fieldName: string): Decimal {
  const parsed = finiteDecimal(value, fieldName);

  if (parsed.lt(0)) {
    throw new Error(`${fieldName} must be nonnegative`);
  }

  return parsed;
}

function finiteDecimal(value: string, fieldName: string): Decimal {
  if (!PLAIN_DECIMAL_PATTERN.test(value)) {
    throw new Error(`${fieldName} must be a plain decimal string`);
  }

  try {
    const parsed = decimal(value);

    if (!parsed.isFinite()) {
      throw new Error(`${fieldName} must be finite`);
    }

    return parsed;
  } catch {
    throw new Error(`${fieldName} must be a finite decimal`);
  }
}

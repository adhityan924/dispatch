"""Categorical models fitted to grouped binomial counts, using the standard library."""
from collections import Counter, defaultdict
from math import exp, log


def sigmoid(margin):
    return 1 / (1 + exp(-margin))


def totals(cells, margin):
    for x, (n, hits) in cells.items():
        p = sigmoid(margin[x])
        yield x, n, hits - n * p, n * p * (1 - p)


def groups(cells, margin, column):
    result = defaultdict(lambda: [0, 0.0, 0.0])
    for x, n, gradient, hessian in totals(cells, margin):
        row = result[x[column]]
        row[0] += n
        row[1] += gradient
        row[2] += hessian
    return result


def logistic(cells, prior, penalty=5):
    """Update each categorical block with a diagonal Newton step."""
    margin = dict.fromkeys(cells, prior)
    weights = [Counter() for _ in next(iter(cells))]
    for _ in range(16):
        for j, coefficients in enumerate(weights):
            stats = groups(cells, margin, j)
            delta = {value: (g - penalty * coefficients[value]) / (h + penalty)
                     for value, (_, g, h) in stats.items()}
            coefficients.update(delta)
            for x in cells:
                margin[x] += delta[x[j]]
    return lambda x: sigmoid(prior + sum(w[v] for w, v in zip(weights, x)))


def tree(cells, margin, depth=2):
    """Choose a category split by regularized logistic loss reduction."""
    residuals = list(totals(cells, margin))
    count = sum(n for _, n, _, _ in residuals)
    gradient = sum(g for _, _, g, _ in residuals)
    hessian = sum(h for _, _, _, h in residuals)

    def score(g, h):
        return g * g / (h + 5)

    best = score(gradient, hessian)
    split = None
    if depth and count >= 100:
        for j in range(len(next(iter(cells)))):
            for value, (n, g, h) in groups(cells, margin, j).items():
                if min(n, count - n) < 50:
                    continue
                gain = score(g, h) + score(gradient - g, hessian - h)
                if gain > best:
                    best, split = gain, (j, value)
    if split is None:
        return lambda x: gradient / (hessian + 5)
    column, category = split
    children = [{}, {}]
    for x, y in cells.items():
        children[x[column] == category][x] = y
    left, right = (tree(child, margin, depth - 1) for child in children)
    return lambda x: (right if x[column] == category else left)(x)


def boosted(cells, prior):
    margin = dict.fromkeys(cells, prior)
    forest = []
    for _ in range(40):
        weak = tree(cells, margin)
        forest.append(weak)
        for x in cells:
            margin[x] += 0.2 * weak(x)
    return lambda x: sigmoid(prior + 0.2 * sum(weak(x) for weak in forest))


def fit(samples):
    cells = defaultdict(lambda: [0, 0])
    counts, delayed = Counter(), Counter()
    for x, y in samples:
        cells[x][0] += 1
        cells[x][1] += y
        counts[x[0]] += 1
        delayed[x[0]] += y
    total, late = sum(counts.values()), sum(delayed.values())
    if not 0 < late < total:
        raise ValueError("Both classes are required")
    prior = log(late / (total - late))
    logit = logistic(cells, prior)
    boost = boosted(cells, prior)

    def predict(x):
        rate = (delayed[x[0]] + 20 * late / total) / (counts[x[0]] + 20)
        return [round(score, 7) for score in (rate, logit(x), boost(x))]

    return predict

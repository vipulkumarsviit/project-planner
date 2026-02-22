/**
 * graph.ts
 *
 * Dependency graph operations for task lists:
 * 1. Build adjacency list from task dependencies
 * 2. Detect cycles (DFS with colour marking)
 * 3. Suggest intelligent cycle breaks
 * 4. Compute critical path (longest path in DAG)
 * 5. Identify parallelizable tasks (topological layers)
 *
 * All algorithms are deterministic and O(V + E).
 * No heuristic shortcuts — correctness takes priority over speed here.
 */

import { Task, GraphNode, ValidationError, CriticalPathResult } from '@/types/index';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Foundational task categories that should "win" when breaking a cycle.
// We prefer to keep infrastructure stable and break dependencies that point back to it.
const FOUNDATIONAL_CATEGORIES: string[] = ['setup', 'database', 'auth', 'infrastructure'];

type NodeColor = 'white' | 'grey' | 'black';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Build an adjacency list from the task list.
 * Validates that all dependency IDs actually exist in the task list.
 * Returns the graph plus any reference errors found.
 */
export function buildGraph(tasks: Task[]): {
    graph: Map<string, GraphNode>;
    referenceErrors: ValidationError[];
} {
    const taskMap = new Map<string, Task>(tasks.map((t) => [t.id, t]));
    const referenceErrors: ValidationError[] = [];
    const graph = new Map<string, GraphNode>();

    for (const task of tasks) {
        const validDeps: string[] = [];

        for (const depId of task.dependencies) {
            if (!taskMap.has(depId)) {
                referenceErrors.push({
                    code: 'INVALID_DEPENDENCY_REF',
                    message: `Task "${task.title}" references dependency "${depId}" which does not exist in the task list.`,
                    affectedTaskIds: [task.id],
                    detail: `Missing dependency ID: ${depId}`,
                });
            } else {
                validDeps.push(depId);
            }
        }

        graph.set(task.id, {
            id: task.id,
            deps: validDeps,
            estimatedHours: task.estimatedHours,
        });
    }

    return { graph, referenceErrors };
}

/**
 * Detect all cycles in the dependency graph using DFS with colour marking.
 *
 * Algorithm:
 *   - White (0): not visited
 *   - Grey (1): currently on the DFS stack (back edge = cycle)
 *   - Black (2): fully explored, no cycle through this node
 *
 * Returns array of cycles, each cycle is an ordered list of task IDs.
 */
export function detectCycles(graph: Map<string, GraphNode>): string[][] {
    const color = new Map<string, NodeColor>();
    const parent = new Map<string, string | null>();
    const cycles: string[][] = [];

    for (const id of graph.keys()) {
        color.set(id, 'white');
        parent.set(id, null);
    }

    function dfs(nodeId: string): void {
        color.set(nodeId, 'grey');
        const node = graph.get(nodeId);
        if (!node) return;

        for (const depId of node.deps) {
            if (color.get(depId) === 'grey') {
                // Back edge found → reconstruct cycle
                const cycle = reconstructCycle(nodeId, depId, parent);
                cycles.push(cycle);
            } else if (color.get(depId) === 'white') {
                parent.set(depId, nodeId);
                dfs(depId);
            }
            // Black = already fully explored, no cycle via this path
        }

        color.set(nodeId, 'black');
    }

    for (const id of graph.keys()) {
        if (color.get(id) === 'white') {
            dfs(id);
        }
    }

    // Deduplicate cycles (same set of nodes, different start point)
    return deduplicateCycles(cycles);
}

/**
 * Reconstruct the cycle path from parent map.
 * Traces back from the node where the back edge was found.
 */
function reconstructCycle(
    backEdgeFrom: string,
    cycleTarget: string,
    parent: Map<string, string | null>
): string[] {
    const path: string[] = [cycleTarget, backEdgeFrom];
    let current = backEdgeFrom;

    // Walk up the parent chain until we reach cycleTarget again
    let steps = 0;
    while (current !== cycleTarget && steps < 1000) {
        const p = parent.get(current);
        if (p === null || p === undefined) break;
        current = p;
        path.push(current);
        steps++;
    }

    return path.reverse();
}

/**
 * Deduplicate cycles by sorting their node sets and comparing.
 */
function deduplicateCycles(cycles: string[][]): string[][] {
    const seen = new Set<string>();
    return cycles.filter((cycle) => {
        const key = [...cycle].sort().join('|');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * For each detected cycle, suggest which edge to break.
 *
 * Heuristic:
 *   1. Prefer breaking an edge where the dependency points FROM a
 *      non-foundational task TO a foundational one (unusual flow).
 *   2. If all tasks in cycle are same tier, break the edge involving
 *      the task with the highest estimated hours (it probably does too much).
 *   3. Last resort: break the first edge in the cycle.
 */
export function suggestCycleBreaks(
    cycles: string[][],
    tasks: Task[]
): Array<{ cycle: string[]; breakEdge: [string, string]; reason: string }> {
    const taskMap = new Map<string, Task>(tasks.map((t) => [t.id, t]));

    return cycles.map((cycle) => {
        // Score each edge in cycle: lower = better to break
        let bestEdge: [string, string] = [cycle[0], cycle[1]];
        let bestReason = 'Breaking first edge in cycle (default heuristic)';
        let bestScore = Infinity;

        for (let i = 0; i < cycle.length - 1; i++) {
            const from = cycle[i];
            const to = cycle[i + 1];
            const fromTask = taskMap.get(from);
            const toTask = taskMap.get(to);

            if (!fromTask || !toTask) continue;

            const fromIsFoundational = FOUNDATIONAL_CATEGORIES.includes(fromTask.category);
            const toIsFoundational = FOUNDATIONAL_CATEGORIES.includes(toTask.category);

            let score = 5; // default
            let reason = `Breaking dependency from "${fromTask.title}" → "${toTask.title}"`;

            // Penalty for breaking an edge FROM a foundational task — keep those stable
            if (fromIsFoundational) score += 10;

            // Bonus for breaking INTO a foundational task (unusual dependency direction)
            if (toIsFoundational && !fromIsFoundational) {
                score -= 5;
                reason =
                    `Breaking "${fromTask.title}" → "${toTask.title}": a non-infrastructure task should not ` +
                    `depend on "${toTask.title}" as well — likely the dependency is reversed. ` +
                    `Consider whether "${fromTask.title}" actually uses ${toTask.title} or just needs to be ordered after it.`;
            }

            // Prefer breaking edge from highest-hour task (it likely does too much)
            if (fromTask.estimatedHours > 6) score -= 2;

            if (score < bestScore) {
                bestScore = score;
                bestEdge = [from, to];
                bestReason = reason;
            }
        }

        return { cycle, breakEdge: bestEdge, reason: bestReason };
    });
}

/**
 * Compute the critical path: the longest path through the dependency DAG.
 *
 * Algorithm: topological sort (Kahn's) + DP longest path.
 * If cycles exist, skips cycle members and returns partial result.
 *
 * Returns: ordered list of task IDs on the critical path + total hours.
 */
export function computeCriticalPath(
    tasks: Task[],
    graph: Map<string, GraphNode>
): CriticalPathResult & { isPartial: boolean } {
    if (tasks.length === 0) {
        return { taskIds: [], totalHours: 0, estimatedDays: null, isPartial: false };
    }

    const ids = Array.from(graph.keys());
    const inDegree = new Map<string, number>();
    const reverseAdj = new Map<string, string[]>(); // who depends on me

    for (const id of ids) {
        inDegree.set(id, 0);
        reverseAdj.set(id, []);
    }

    for (const [id, node] of graph.entries()) {
        for (const dep of node.deps) {
            if (graph.has(dep)) {
                inDegree.set(id, (inDegree.get(id) ?? 0) + 1);
                reverseAdj.get(dep)!.push(id);
            }
        }
    }

    // Kahn's topological sort
    const queue: string[] = [];
    for (const [id, deg] of inDegree.entries()) {
        if (deg === 0) queue.push(id);
    }

    const taskMap = new Map<string, Task>(tasks.map((t) => [t.id, t]));

    // dp[id] = { hours: max path length ending here, prev: previous task ID }
    const dp = new Map<string, { hours: number; prev: string | null }>();
    for (const id of ids) {
        dp.set(id, { hours: taskMap.get(id)?.estimatedHours ?? 0, prev: null });
    }

    const topoOrder: string[] = [];
    let processed = 0;

    while (queue.length > 0) {
        const cur = queue.shift()!;
        topoOrder.push(cur);
        processed++;

        const curHours = dp.get(cur)!.hours;
        const dependents = reverseAdj.get(cur) ?? [];

        for (const dep of dependents) {
            const depNode = graph.get(dep);
            if (!depNode) continue;

            const newHours = curHours + (taskMap.get(dep)?.estimatedHours ?? 0);
            if (newHours > dp.get(dep)!.hours) {
                dp.set(dep, { hours: newHours, prev: cur });
            }

            inDegree.set(dep, (inDegree.get(dep) ?? 1) - 1);
            if (inDegree.get(dep) === 0) queue.push(dep);
        }
    }

    const isPartial = processed < ids.length; // true if cycles exist

    // Find the end of the critical path (max dp value)
    let maxHours = 0;
    let criticalEnd: string | null = null;

    for (const [id, val] of dp.entries()) {
        if (val.hours > maxHours) {
            maxHours = val.hours;
            criticalEnd = id;
        }
    }

    // Reconstruct path by following prev pointers
    const criticalPath: string[] = [];
    let cur: string | null = criticalEnd;

    while (cur !== null) {
        criticalPath.unshift(cur);
        cur = dp.get(cur)?.prev ?? null;
    }

    return {
        taskIds: criticalPath,
        totalHours: parseFloat(maxHours.toFixed(2)),
        estimatedDays: null, // caller fills this in with hoursPerDay
        isPartial,
    };
}

/**
 * Identify tasks that can be executed in parallel (same topological layer).
 *
 * Layer 0 = no dependencies
 * Layer 1 = only depends on layer 0
 * etc.
 *
 * Returns groups of task IDs that can be parallelized.
 */
export function findParallelizableTasks(
    tasks: Task[],
    graph: Map<string, GraphNode>
): string[][] {
    const layer = new Map<string, number>();
    const ids = Array.from(graph.keys());

    // Assign layer numbers via topological DP
    const inDegree = new Map<string, number>(ids.map((id) => [id, 0]));

    for (const node of graph.values()) {
        for (const dep of node.deps) {
            if (graph.has(dep)) {
                inDegree.set(node.id, (inDegree.get(node.id) ?? 0) + 1);
            }
        }
    }

    const queue: string[] = [];
    for (const [id, deg] of inDegree.entries()) {
        if (deg === 0) {
            queue.push(id);
            layer.set(id, 0);
        }
    }

    while (queue.length > 0) {
        const cur = queue.shift()!;
        const curLayer = layer.get(cur) ?? 0;
        const curNode = graph.get(cur);
        if (!curNode) continue;

        // Find tasks that depend on cur
        for (const [id, node] of graph.entries()) {
            if (node.deps.includes(cur)) {
                const newLayer = curLayer + 1;
                if (!layer.has(id) || layer.get(id)! < newLayer) {
                    layer.set(id, newLayer);
                }
                inDegree.set(id, (inDegree.get(id) ?? 1) - 1);
                if (inDegree.get(id) === 0) queue.push(id);
            }
        }
    }

    // Group by layer
    const maxLayer = Math.max(0, ...layer.values());
    const groups: string[][] = Array.from({ length: maxLayer + 1 }, () => []);

    for (const [id, l] of layer.entries()) {
        groups[l].push(id);
    }

    // Annotate tasks with their layer number (mutates tasks array)
    for (const task of tasks) {
        if (layer.has(task.id)) {
            task.layer = layer.get(task.id);
        }
    }

    return groups.filter((g) => g.length > 1); // only groups with actual parallelism
}

/**
 * Generate ValidationError objects for each detected cycle.
 */
export function cyclesToValidationErrors(
    cycles: string[][],
    tasks: Task[],
    suggestions: Array<{ cycle: string[]; breakEdge: [string, string]; reason: string }>
): ValidationError[] {
    const taskMap = new Map<string, Task>(tasks.map((t) => [t.id, t]));

    return cycles.map((cycle, i) => {
        const cycleDisplay = cycle
            .map((id) => taskMap.get(id)?.title ?? id)
            .join(' → ');

        const suggestion = suggestions[i];
        const breakFrom = taskMap.get(suggestion.breakEdge[0])?.title ?? suggestion.breakEdge[0];
        const breakTo = taskMap.get(suggestion.breakEdge[1])?.title ?? suggestion.breakEdge[1];

        return {
            code: 'CIRCULAR_DEPENDENCY',
            message: `Circular dependency detected: ${cycleDisplay}`,
            affectedTaskIds: [...new Set(cycle)],
            detail: `Suggested fix: remove the dependency "${breakFrom}" → "${breakTo}". Reason: ${suggestion.reason}`,
        };
    });
}

// The server displays this exact function and the browser runs it against the examples.
export function twoSum(nums, target) {
  const seen = new Map();

  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];
    if (seen.has(complement)) {
      return [seen.get(complement), i];
    }
    seen.set(nums[i], i);
  }

  return [];
}

export function checkSolution() {
  return [
    { nums: [2, 7, 11, 15], target: 9, expected: [0, 1] },
    { nums: [3, 2, 4], target: 6, expected: [1, 2] },
    { nums: [3, 3], target: 6, expected: [0, 1] },
  ].map(({ nums, target, expected }) => {
    const answer = twoSum(nums, target);
    return { nums, target, answer, passed: String(answer) === String(expected) };
  });
}

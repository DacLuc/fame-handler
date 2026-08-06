import { resolveCurrentGitRepository } from './git.js';
import { createFameTracker } from './tracker.js';

/** @deprecated Use `FameTracker.track` or the CLI report instead. */
export function celebrateStar(): void {
  console.log('\n🌟 CONGRATULATIONS 🌟');
  console.log('Your repo just got its first star!');
  console.log("Remember us when you're famous. 😎\n");
}

/** @deprecated Use `FameReport.insights` instead. */
export function howToHandleFame(): void {
  const adviceList = [
    "Always be humble. But also add 'Star Dev' to your LinkedIn.",
    'Reply to issues... eventually.',
    'Tweet about it, then mute the thread.',
    'Frame a screenshot of that 1-star moment.',
    "Celebrate responsibly. Don't rewrite your whole app overnight.",
    "Print 'Open Source Influencer' on a mug.",
  ];
  const advice = adviceList[Math.floor(Math.random() * adviceList.length)] ?? adviceList[0];
  console.log(`\n🧠 Fame Tip: ${advice}\n`);
}

/** @deprecated Render report milestones through the CLI instead. */
export function showConfetti(message = 'You did something awesome!'): void {
  console.log(`\n🎉🎉🎉 ${message} 🎉🎉🎉`);
  console.log('      ✨💫🌟✨💫🌟\n');
}

/** @deprecated Use `calculateFameScore` for a structured 0–100 score. */
export function fameScore(stars = 0, forks = 0, issues = 0): string {
  const score = stars * 10 + forks * 15 + issues * 5;
  let title: string;

  if (score === 0) title = 'Undiscovered Genius';
  else if (score < 50) title = 'Rising Indie Dev';
  else if (score < 200) title = 'Open Source Rockstar';
  else title = 'Certified GitHub Celebrity';

  return `🔥 Your Fame Score: ${score} (${title})`;
}

/** @deprecated Use `FameTracker.report` for structured data and typed errors. */
export async function trackGithubFame(): Promise<void> {
  try {
    const repository = await resolveCurrentGitRepository();
    const report = await createFameTracker().report(repository);
    const { snapshot } = report;
    console.log(`📦 Tracking GitHub repo: ${snapshot.fullName}`);
    console.log(
      `⭐ Stars: ${snapshot.metrics.stars}, 🍴 Forks: ${snapshot.metrics.forks}, 🐛 Open items: ${snapshot.metrics.openItems}`,
    );
    console.log(`${report.score.value}/100 (${report.score.label})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected tracking failure.';
    console.error(`❌ Error fetching GitHub data: ${message}`);
  }
}

import { requestExpandedMode } from '@devvit/web/client';
import { dailyChallenge, toDay } from '../shared/daily';
import { describeDaily } from './game/bouts';

const daily = document.getElementById('daily');
if (daily) {
  const challenge = dailyChallenge(toDay(Date.now()));
  daily.textContent = `Daily #${challenge.number}: ${describeDaily(challenge)}`;
}

document.getElementById('start-button')?.addEventListener('click', (event) => {
  requestExpandedMode(event, 'game');
});

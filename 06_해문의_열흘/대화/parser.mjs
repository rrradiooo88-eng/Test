import { EXPR, VOICE_TAGS } from './characters.mjs';
// 언어 모델이 흘려보내는 글을 화면용, 음성용, 표정으로 나눈다.
// 표시가 두 조각으로 잘려 들어와도 닫힐 때까지 모아 두었다가 처리한다.
export class ReplyParser {
  constructor(on) { this.on = on; this.hold = ''; this.close = ''; }
  push(s) {
    let show = '', say = '';
    const out = () => { if (show || say) this.on({ show, say }); show = say = ''; };
    for (const ch of s) {
      if (this.close) {
        if (ch !== this.close) { this.hold += ch; if (this.hold.length > 60) { this.hold = ''; this.close = ''; } continue; }
        const tag = this.hold.trim().toLowerCase(), square = this.close === ']';
        this.hold = this.close = '';
        if (square && EXPR.includes(tag)) { out(); this.on({ expr: tag }); }
        else if (square && VOICE_TAGS.includes(tag)) say += `[${tag}] `;
      } else if (ch === '[') this.close = ']';
      else if (ch === '(') this.close = ')';
      else if (ch !== '*') { show += ch; say += ch; }
    }
    out();
  }
}

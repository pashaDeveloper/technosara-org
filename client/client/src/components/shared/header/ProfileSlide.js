import { Component, createRef } from "react";

const timing = { duration: 480, easing: "cubic-bezier(.22, .72, .18, 1)" };

export default class ProfileSlide extends Component {
  panel = createRef();
  exit = createRef();

  getSnapshotBeforeUpdate(previous) {
    if (previous.index === this.props.index ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !this.panel.current.animate) return null;

    // Keep the outgoing view visible without mounting a second live form.
    const panel = this.panel.current;
    return {
      copy: panel.cloneNode(true),
      transform: getComputedStyle(panel).transform,
    };
  }

  componentDidUpdate(previous, state, snapshot) {
    if (!snapshot) return;
    const panel = this.panel.current;
    const exit = this.exit.current;
    const direction = previous.index < this.props.index ? 1 : -1;
    const offset = sign => `translate3d(${sign * 100}%, 0, 0)`;
    for (const node of [panel, exit]) {
      node.getAnimations().forEach(animation => animation.cancel());
    }
    exit.inert = true;
    snapshot.copy.querySelectorAll("input,button,fieldset").forEach(control => {
      control.disabled = true;
    });
    exit.replaceChildren(snapshot.copy);
    const outgoing = exit.animate([
      { transform: snapshot.transform, opacity: 1 },
      { transform: offset(direction), opacity: 0 },
    ], timing);
    outgoing.onfinish = () => snapshot.copy.remove();
    panel.animate([
      { transform: offset(-direction), opacity: 0 },
      { transform: "translate3d(0,0,0)", opacity: 1 },
    ], timing);
  }

  render() {
    return (
      <div className="relative h-full min-w-0 overflow-hidden">
        <div ref={this.exit} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0" />
        <div ref={this.panel}>{this.props.children}</div>
      </div>
    );
  }
}

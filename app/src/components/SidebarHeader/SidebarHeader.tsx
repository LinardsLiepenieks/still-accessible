import { Button } from "../Button/Button.tsx";
import "./SidebarHeader.css";

/** Brand and New experiment, the top of the sidebar on every screen. */
export function SidebarHeader({ newCurrent = false }: { newCurrent?: boolean }) {
  return (
    <div className="sbhead">
      <div className="sbhead-brand">
        Still accessible<span>?</span>
      </div>
      <Button to="/new" icon="plus" current={newCurrent} wide>
        New experiment
      </Button>
    </div>
  );
}

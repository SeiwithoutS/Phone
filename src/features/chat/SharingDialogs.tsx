import { Dialog } from '../../components/phone'

export function SharedHistoryViewerModal() {
  return (
    <Dialog id="shared-history-viewer-modal">
      <div className="modal-content" style={{ height: "80%" }}>
        <div className="modal-header">
          {" "}
          <span id="shared-history-viewer-title">Chat History</span>
          {" "}
        </div>
        <div className="modal-body" id="shared-history-viewer-content" style={{ backgroundColor: "#f0f2f5" }}>{" "}</div>
        <div className="modal-footer">
          {" "}
          <button className="save" id="close-shared-history-viewer-btn" style={{ width: "100%" }} type="button">Close</button>
          {" "}
        </div>
      </div>
    </Dialog>
  )
}

export function ShareTargetModal() {
  return (
    <Dialog id="share-target-modal">
      <div className="modal-content" style={{ height: "70%" }}>
        <div className="modal-header">
          {" "}
          <span>{"Share to…"}</span>
          {" "}
        </div>
        <div className="modal-body" id="share-target-list" style={{ padding: "0" }}>{" "}</div>
        <div className="modal-footer">
          {" "}
          <button className="cancel" id="cancel-share-target-btn" type="button">Cancel</button>
          {" "}
          <button className="save" id="confirm-share-target-btn" type="button">Confirm Share</button>
          {" "}
        </div>
      </div>
    </Dialog>
  )
}

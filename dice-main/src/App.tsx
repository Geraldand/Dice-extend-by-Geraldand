import Stack from "@mui/material/Stack";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";

import { InteractiveTray } from "./tray/InteractiveTray";
import { Sidebar } from "./controls/Sidebar";
import { useDiceControlsStore } from "./controls/store";

export function App() {
  const onboardingCompleted = useDiceControlsStore(
    (state) => state.onboardingCompleted
  );
  const setOnboardingCompleted = useDiceControlsStore(
    (state) => state.setOnboardingCompleted
  );

  const handleCloseOnboarding = () => {
    setOnboardingCompleted(true);
  };

  return (
    <Container disableGutters maxWidth="md">
      <Stack direction="row" justifyContent="center">
        <Sidebar />
        <InteractiveTray />
      </Stack>

      <Dialog
        open={!onboardingCompleted}
        onClose={handleCloseOnboarding}
        PaperProps={{
          sx: {
            backgroundColor: "background.paper",
            borderRadius: 1,
            p: 1,
            maxWidth: "300px",
          },
        }}
      >
        <DialogTitle
          sx={{ p: 1.5, pb: 0.5, fontSize: "1rem", fontWeight: "bold" }}
        >
          擴充功能說明
        </DialogTitle>
        <DialogContent sx={{ p: 1.5, py: 0.5 }}>
          <Stack gap={1} sx={{ color: "text.primary", mt: 0.5 }}>
            <Typography variant="body2">
              點選調色盤開啟個人工坊，自訂介面配色、爆擊特效、3D 骰子染色與常用公式。
            </Typography>
            <Typography variant="body2">
              擲骰紀錄採本機永久儲存，支援搜尋、手氣統計與一鍵重骰。
            </Typography>
            <Typography variant="body2">
              左鍵增加骰子，右鍵減少骰子。
            </Typography>
            <Typography variant="body2">
              移至骰子上可顯示類型提示。
            </Typography>
            <Typography variant="body2">
              長按骰子可修改圖樣。
            </Typography>
            <Typography variant="body2">
              擲骰紀錄可檢視所有擲骰結果。
            </Typography>
            <Typography variant="body2">
              +/-按鈕可設定加值與優劣勢。
            </Typography>
            <Typography variant="body2">
              右下角彈窗可點擊關閉。
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 1.5, pt: 1 }}>
          <Button
            onClick={handleCloseOnboarding}
            variant="contained"
            color="primary"
            size="small"
            fullWidth
          >
            確定
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
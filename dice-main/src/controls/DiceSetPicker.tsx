import { useState } from "react";

import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Menu from "@mui/material/Menu";
import { styled } from "@mui/material/styles";

import { diceSets } from "../sets/diceSets";
import { useDiceControlsStore } from "./store";

const PreviewImage = styled("img")({
  width: "32px",
  height: "32px",
});

export function DiceSetPicker() {
  const diceSet = useDiceControlsStore((state) => state.diceSet);
  const changeDiceSet = useDiceControlsStore((state) => state.changeDiceSet);
  const resetCustomStyles = useDiceControlsStore((state) => state.resetCustomStyles);

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);
  
  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    setAnchorEl(event.currentTarget);
  }
  
  function handleClose() {
    setAnchorEl(null);
  }

  return (
    <>
      <IconButton
        aria-label="change dice set"
        id="dice-set-button"
        aria-controls={open ? "dice-set-menu" : undefined}
        aria-haspopup="true"
        aria-expanded={open ? "true" : undefined}
        onClick={handleClick}
        sx={{
          padding: "4px",
          backgroundColor: "rgba(255, 255, 255, 0.16) !important",
        }}
      >
        <PreviewImage src={diceSet.previewImage} />
      </IconButton>
      <Menu
        id="dice-set-menu"
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        MenuListProps={{
          "aria-labelledby": "dice-set-button",
        }}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "center",
        }}
        transformOrigin={{
          vertical: "top",
          horizontal: "center",
        }}
        sx={{ my: 1 }}
        marginThreshold={0}
      >
        <Stack gap={1} alignItems="center" p="2px">
          {diceSets.map((set) => {
            const isActive = diceSet.id === set.id;
            
            return (
              <IconButton
                key={set.id}
                aria-label={set.name}
                onClick={() => {
                  if (isActive) {
                    resetCustomStyles();
                  } else {
                    changeDiceSet(set);
                    resetCustomStyles();
                  }
                  handleClose();
                }}
                sx={{
                  padding: "2px",
                  backgroundColor: isActive
                    ? "rgba(255, 255, 255, 0.16) !important"
                    : undefined,
                }}
              >
                <PreviewImage src={set.previewImage} />
              </IconButton>
            );
          })}
        </Stack>
      </Menu>
    </>
  );
}
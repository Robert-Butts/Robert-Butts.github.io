# Circle Packing
# Question: How is total enrollment divided across colleges and their departments?
# Put this script and circlepack.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.
# Also needs: tidygraph, ggraph. Run install.packages(c("tidygraph", "ggraph")) once.

library(tidyverse)
library(tidygraph)
library(ggraph)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

pal <- c("Arts and Humanities" = "#B79CFF", "Business" = "#F0B95A",
         "Health" = "#46D6D1", "Sciences" = "#7FD18C", "All students" = "#1E2530")

df <- read_csv("circlepack.csv", show_col_types = FALSE)

# Circle packing needs a hierarchy: one link from the whole to each college,
# and one link from each college to each of its departments
edges <- bind_rows(
  df |> distinct(college) |> transmute(from = "All students", to = college),
  df |> transmute(from = college, to = department)
)

# One row per circle. Only departments carry a number; R adds them up for the bigger circles
nodes <- tibble(name = unique(c(edges$from, edges$to))) |>
  left_join(df |> select(name = department, students), by = "name") |>
  mutate(students = replace_na(students, 0),
         longest  = map_int(str_split(name, " "), ~ max(nchar(.x))),   # longest word, for label size
         college  = case_when(name %in% df$college    ~ name,
                              name %in% df$department ~ df$college[match(name, df$department)],
                              TRUE                    ~ "All students"))

g <- tbl_graph(nodes = nodes, edges = edges)

set.seed(4)   # the packing starts from a random order; this keeps the picture the same each run
p <- ggraph(g, layout = "circlepack", weight = students) +
  # depth 0 is the whole, 1 a college, 2 a department; colleges are drawn faint so departments stand out
  geom_node_circle(aes(fill = college, alpha = factor(depth)), color = "#161B23", linewidth = 0.8) +
  # labels grow with the circle and shrink for long words, so every name fits inside its circle
  geom_node_text(aes(filter = leaf, label = paste0(str_wrap(name, 8), "\n", students),
                     size = r / pmax(longest, 6)),
                 color = "#161B23", family = font, lineheight = 0.85) +
  # the legend names the colleges; "All students" is the big circle behind them
  scale_fill_manual(values = pal, breaks = setdiff(names(pal), "All students")) +
  scale_size(range = c(2.8, 4.6), guide = "none") +
  scale_alpha_manual(values = c("0" = 1, "1" = 0.28, "2" = 1), guide = "none") +
  coord_fixed(clip = "off") +
  labs(caption = "Each department's circle area shows its students. Sample values, not real data.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(), axis.title = element_blank(),
        legend.position = "right", legend.text = element_text(size = 14),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("circlepack.png", p, width = 9, height = 6, dpi = 200)
p

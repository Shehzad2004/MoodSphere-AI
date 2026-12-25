# Dataset folder

Put your facial-expression dataset here (it is git-ignored, so it is never pushed to GitHub).

Expected layout (FER-2013 image-folder version, e.g. https://www.kaggle.com/datasets/msambare/fer2013):

```
ml/dataset/
├── train/
│   ├── angry/  disgust/  fear/  happy/  neutral/  sad/  surprise/
└── test/
    ├── angry/  disgust/  fear/  happy/  neutral/  sad/  surprise/
```

Then run `python ml/inspect_dataset.py` to check it.
